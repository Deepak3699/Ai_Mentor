import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

from backend.config import RAG_MAX_UPLOAD_BYTES


class TextExtractionError(Exception):
    pass


class UnsupportedFormatError(TextExtractionError):
    def __init__(self):
        super().__init__("Unsupported file format.")


class ExtractionFailedError(TextExtractionError):
    def __init__(self):
        super().__init__("Text extraction failed.")


class FileTooLargeError(TextExtractionError):
    def __init__(self):
        super().__init__("File exceeds the maximum allowed size.")


@dataclass
class ExtractionResult:
    text: str
    structure_hints: dict = field(default_factory=dict)
    warnings: list = field(default_factory=list)


def _get_fence(line):
    match = re.match(r"^ {0,3}(`{3,}|~{3,})", line)
    if match:
        return match.group(1)
    return None


def _is_closing_fence(line, fence):
    pattern = (
        r"^ {0,3}"
        + re.escape(fence[0])
        + "{"
        + str(len(fence))
        + r",}[ \t]*$"
    )
    return re.match(pattern, line) is not None


def normalize_text(text):
    text = unicodedata.normalize("NFC", text)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = "".join(
        char for char in text
        if char in "\n\t" or unicodedata.category(char) != "Cc"
    )

    result = []
    fence = None
    blank_pending = False

    for line in text.split("\n"):
        if fence is not None:
            result.append(line)
            if _is_closing_fence(line, fence):
                fence = None
            continue

        opening_fence = _get_fence(line)
        if opening_fence:
            if blank_pending and result:
                result.append("")
            blank_pending = False
            result.append(line)
            fence = opening_fence
            continue

        line = line.rstrip()

        if not line.strip():
            if result and result[-1] != "":
                blank_pending = True
            continue

        if blank_pending and result:
            result.append("")

        blank_pending = False
        result.append(line)

    if fence is None:
        while result and result[-1] == "":
            result.pop()

    return "\n".join(result)


class TextExtractor:
    def extract(self, text):
        raise NotImplementedError


class PlainTextExtractor(TextExtractor):
    def extract(self, text):
        return ExtractionResult(text=normalize_text(text))


class MarkdownExtractor(TextExtractor):
    def extract(self, text):
        headings = []
        fence = None

        for line in text.split("\n"):
            if fence is not None:
                if _is_closing_fence(line, fence):
                    fence = None
                continue

            opening_fence = _get_fence(line)
            if opening_fence:
                fence = opening_fence
                continue

            match = re.match(r"^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$", line)
            if match:
                headings.append({
                    "level": len(match.group(1)),
                    "text": match.group(2).strip(),
                })

        return ExtractionResult(
            text=normalize_text(text),
            structure_hints={"headings": headings},
        )


class TextExtractorRegistry:
    BINARY_SIGNATURES = (
        b"%PDF-",
        b"\x89PNG\r\n\x1a\n",
        b"\xff\xd8\xff",
        b"GIF87a",
        b"GIF89a",
        b"PK\x03\x04",
        b"\x7fELF",
    )

    def __init__(self, max_size=RAG_MAX_UPLOAD_BYTES):
        self.max_size = max_size
        self.extractors = {
            ".txt": PlainTextExtractor(),
            ".md": MarkdownExtractor(),
            ".markdown": MarkdownExtractor(),
        }

    def extract(self, data, filename, content_type=None):
        """Extract UTF-8 text; reject unsupported encodings and binary data."""
        if not isinstance(data, bytes):
            raise ExtractionFailedError()

        if len(data) > self.max_size:
            raise FileTooLargeError()

        try:
            extension = Path(filename).suffix.lower()
        except (TypeError, ValueError):
            raise UnsupportedFormatError() from None

        extractor = self.extractors.get(extension)

        if extractor is None:
            raise UnsupportedFormatError()

        try:
            if data.startswith(self.BINARY_SIGNATURES) or b"\x00" in data:
                raise ExtractionFailedError()

            text = data.decode("utf-8-sig")

            control_count = sum(
                1 for char in text
                if unicodedata.category(char) == "Cc"
                and char not in "\n\t\r"
            )

            if control_count > max(1, len(text) * 0.05):
                raise ExtractionFailedError()

            return extractor.extract(text)

        except UnicodeDecodeError:
            raise ExtractionFailedError() from None
        except TextExtractionError:
            raise
        except (TypeError, ValueError):
            raise ExtractionFailedError() from None


registry = TextExtractorRegistry()


def extract_text(data, filename, content_type=None):
    return registry.extract(data, filename, content_type)
