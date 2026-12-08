from __future__ import annotations

import asyncio
import re
import json
import sys
from dataclasses import dataclass
from pathlib import Path

try:
    from .. import config
    from .text_normalizer import normalize_text
except ImportError:
    import config
    from text_normalizer import normalize_text


class PdfExtractionError(Exception):
    """Base error for PDF extraction failures."""


class EncryptedPdfError(PdfExtractionError):
    """Raised when the PDF is password-protected."""


class NoExtractableTextError(PdfExtractionError):
    """Raised when the PDF contains no extractable text."""


class CorruptPdfError(PdfExtractionError):
    """Raised when the PDF cannot be parsed."""


class PdfLimitExceededError(PdfExtractionError):
    """Raised when a configured PDF safety limit is exceeded."""


class PdfTimeoutError(PdfExtractionError):
    """Raised when PDF extraction exceeds its time budget."""


@dataclass(frozen=True)
class ExtractedPdfPage:
    page_number: int
    text: str


def normalize_pdf_text(text: str) -> str:
    """Join words split by PDF line wrapping, then apply shared normalization."""
    text = re.sub(r"(?<=\w)-[ \t]*\r?\n[ \t]*(?=\w)", "", text)
    return normalize_text(text)


async def extract_pdf_text(
    pdf_bytes: bytes,
    *,
    max_bytes: int | None = None,
    max_pages: int | None = None,
    timeout_seconds: float | None = None,
    _worker_path: Path | None = None,
) -> list[ExtractedPdfPage]:
    """Extract PDF text in an isolated subprocess with a hard timeout."""

    if not isinstance(pdf_bytes, bytes):
        raise TypeError("pdf_bytes must be bytes.")

    if not pdf_bytes:
        raise CorruptPdfError("The uploaded PDF is empty.")

    if max_bytes is None:
        max_bytes = config.PDF_MAX_BYTES

    if max_pages is None:
        max_pages = config.PDF_MAX_PAGES

    if timeout_seconds is None:
        timeout_seconds = config.PDF_TIMEOUT_SECONDS

    if max_bytes <= 0 or max_pages <= 0 or timeout_seconds <= 0:
        raise ValueError("PDF extraction limits must be greater than zero.")

    if len(pdf_bytes) > max_bytes:
        raise PdfLimitExceededError(
            f"PDF exceeds the {max_bytes}-byte size limit."
        )

    worker_path = (
        Path(_worker_path)
        if _worker_path is not None
        else Path(__file__).with_name("pdf_worker.py")
    )

    process = None

    try:
        process = await asyncio.create_subprocess_exec(
            sys.executable,
            str(worker_path),
            str(max_pages),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        stdout, stderr = await asyncio.wait_for(
            process.communicate(input=pdf_bytes),
            timeout=timeout_seconds,
        )

    except asyncio.TimeoutError as exc:
        if process is not None and process.returncode is None:
            process.kill()
            await process.communicate()

        raise PdfTimeoutError(
            f"PDF extraction exceeded {timeout_seconds} seconds."
        ) from exc

    except asyncio.CancelledError:
        if process is not None and process.returncode is None:
            process.kill()
            await process.communicate()
        raise

    except OSError as exc:
        raise CorruptPdfError(
            "Could not start the PDF extraction worker."
        ) from exc

    if process.returncode != 0:
        raise CorruptPdfError(
            "PDF extraction worker failed."
        )

    try:
        result = json.loads(stdout.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise CorruptPdfError(
            "PDF extraction worker returned invalid output."
        ) from exc

    if not isinstance(result, dict):
        raise CorruptPdfError(
            "PDF extraction worker returned invalid output."
        )

    error = result.get("error")

    if error == "encrypted":
        raise EncryptedPdfError(
            result.get("message", "PDF is encrypted.")
        )

    if error == "page_limit":
        raise PdfLimitExceededError(
            result.get("message", "PDF exceeds the page limit.")
        )

    if error == "no_text":
        raise NoExtractableTextError(
            result.get("message", "PDF contains no extractable text.")
        )

    if error == "corrupt":
        raise CorruptPdfError(
            result.get("message", "PDF could not be parsed.")
        )

    if error:
        raise CorruptPdfError("Unknown PDF extraction error.")

    try:
        pages = result["pages"]

        if not isinstance(pages, list):
            raise ValueError("Invalid pages data.")

        return [
            ExtractedPdfPage(
                page_number=int(page["page_number"]),
                text=normalize_pdf_text(page["text"]),
            )
            for page in pages
        ]

    except (KeyError, TypeError, ValueError) as exc:
        raise CorruptPdfError(
            "PDF extraction worker returned invalid page data."
        ) from exc
