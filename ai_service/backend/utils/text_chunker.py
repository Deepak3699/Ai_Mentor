
"""
Text chunking utilities for the AI Mentor application.

Splits extracted documents into smaller sections while preserving
Markdown headings, paragraphs and fenced code blocks.
"""

import hashlib
import re

from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class ChunkConfig:
    """Settings used when splitting a document."""

    chunk_size: int = 500
    chunk_overlap: int = 50
    min_chunk_size: int = 100

    def __post_init__(self):
        if self.chunk_size <= 0:
            raise ValueError("chunk_size must be greater than zero")

        if not 0 <= self.chunk_overlap < self.chunk_size:
            raise ValueError(
                "chunk_overlap must be smaller than chunk_size"
            )

        if self.min_chunk_size < 0:
            raise ValueError("min_chunk_size cannot be negative")


@dataclass(frozen=True)
class SourceDocument:
    """Extracted document and its source information."""

    text: str
    course: Optional[str] = None
    module: Optional[str] = None
    lesson: Optional[str] = None
    page_range: Optional[tuple[int, int]] = None


@dataclass(frozen=True)
class HeadingPath:
    """Heading information used to identify a chunk's location."""

    course: Optional[str] = None
    module: Optional[str] = None
    lesson: Optional[str] = None
    headings: tuple[str, ...] = ()


@dataclass(frozen=True)
class TextChunk:
    """A chunk of text with metadata required for retrieval."""

    index: int
    text: str
    heading_path: HeadingPath
    page_range: Optional[tuple[int, int]]
    token_estimate: int
    content_hash: str
    embedding_text: str


@dataclass(frozen=True)
class _TextUnit:
    """A paragraph or code block with its heading information."""

    text: str
    heading_path: HeadingPath
    is_code: bool = False


# --------------------------------------------------
# Basic utilities
# --------------------------------------------------

def estimate_tokens(text: str) -> int:
    """
    Estimate token count without an external tokenizer.

    Uses approximately four characters per token.
    This is an approximation, not an exact tokenizer.
    """
    return (len(text) + 3) // 4


def generate_hash(text: str) -> str:
    """Return a SHA-256 hash of the supplied text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _create_embedding_text(
    text: str,
    heading_path: HeadingPath
) -> str:
    """Add heading context to the text sent for embedding."""

    headings = [
        heading_path.course,
        heading_path.module,
        heading_path.lesson,
        *heading_path.headings,
    ]

    title = " > ".join(item for item in headings if item)

    if not title:
        return text

    return f"{title}\n\n{text}"


# --------------------------------------------------
# Splitting text
# --------------------------------------------------

def _split_long_sentence(
    sentence: str,
    chunk_size: int
) -> list[str]:
    """Split a long sentence at word boundaries."""

    parts = []
    current_words = []

    for word in sentence.split():
        candidate = " ".join(current_words + [word])

        if current_words and estimate_tokens(candidate) > chunk_size:
            parts.append(" ".join(current_words))
            current_words = [word]
        else:
            current_words.append(word)

    if current_words:
        parts.append(" ".join(current_words))

    return parts


def _text_suffix_within_token_budget(text: str, token_budget: int) -> str:
    """Return the largest word-boundary suffix within the token budget."""

    suffix = []

    for word in reversed(text.split()):
        candidate = " ".join([word, *suffix])

        if estimate_tokens(candidate) > token_budget:
            break

        suffix.insert(0, word)

    return " ".join(suffix)


def _split_paragraph(
    paragraph: str,
    chunk_size: int
) -> list[str]:
    """Split an oversized paragraph into sentences."""

    if estimate_tokens(paragraph) <= chunk_size:
        return [paragraph]

    sentences = re.split(
        r"(?<=[.!?])\s+",
        paragraph.strip()
    )

    parts = []
    current = ""

    for sentence in sentences:
        if estimate_tokens(sentence) > chunk_size:
            sentence_parts = _split_long_sentence(
                sentence,
                chunk_size
            )
        else:
            sentence_parts = [sentence]

        for part in sentence_parts:
            candidate = f"{current} {part}".strip()

            if current and estimate_tokens(candidate) > chunk_size:
                parts.append(current)
                current = part
            else:
                current = candidate

    if current:
        parts.append(current)

    return parts


# --------------------------------------------------
# Reading document structure
# --------------------------------------------------

def _parse_document(
    document: SourceDocument,
    config: ChunkConfig
) -> list[_TextUnit]:
    """Extract paragraphs and code blocks while tracking headings."""

    units = []
    heading_stack = {}

    paragraph_lines = []
    code_lines = []

    inside_code = False
    opening_fence = ""
    fence_marker = ""

    def get_heading_path():
        return HeadingPath(
            course=document.course,
            module=document.module,
            lesson=document.lesson,
            headings=tuple(
                heading_stack[level]
                for level in sorted(heading_stack)
            ),
        )

    def add_paragraph():
        if not paragraph_lines:
            return

        paragraph = "\n".join(paragraph_lines).strip()
        paragraph_lines.clear()

        paragraph_chunk_size = (
            config.chunk_size - config.chunk_overlap - 1
            if config.chunk_overlap
            else config.chunk_size
        )

        for part in _split_paragraph(
            paragraph,
            max(1, paragraph_chunk_size)
        ):
            units.append(
                _TextUnit(part, get_heading_path())
            )

    def add_code_block():
        if not code_lines:
            return

        code = "\n".join(code_lines)
        code_lines.clear()

        # Keep the language identifier and original fence.
        block = f"{opening_fence}\n{code}\n{fence_marker}"
        path = get_heading_path()

        if estimate_tokens(block) <= config.chunk_size:
            units.append(
                _TextUnit(block, path, is_code=True)
            )
            return

        # Large code blocks are split only between lines.
        current_lines = []

        for line in code.splitlines():
            candidate_lines = current_lines + [line]
            candidate = (
                f"{opening_fence}\n"
                + "\n".join(candidate_lines)
                + f"\n{fence_marker}"
            )

            if (
                current_lines
                and estimate_tokens(candidate) > config.chunk_size
            ):
                part = (
                    f"{opening_fence}\n"
                    + "\n".join(current_lines)
                    + f"\n{fence_marker}"
                )

                units.append(
                    _TextUnit(part, path, is_code=True)
                )
                current_lines = [line]
            else:
                current_lines.append(line)

        if current_lines:
            part = (
                f"{opening_fence}\n"
                + "\n".join(current_lines)
                + f"\n{fence_marker}"
            )
            units.append(
                _TextUnit(part, path, is_code=True)
            )

    for line in document.text.splitlines():
        stripped = line.strip()

        fence_match = re.match(r"^(`{3,}|~{3,})", stripped)

        if inside_code:
            if (
                fence_match
                and fence_match.group(1)[0] == fence_marker[0]
                and len(fence_match.group(1)) >= len(fence_marker)
            ):
                add_code_block()
                inside_code = False
                opening_fence = ""
                fence_marker = ""
            else:
                code_lines.append(line)

            continue

        if fence_match:
            add_paragraph()
            opening_fence = stripped
            fence_marker = fence_match.group(1)
            inside_code = True
            continue

        heading_match = re.match(
            r"^(#{1,6})\s+(.+?)\s*#*\s*$",
            stripped
        )

        if heading_match:
            add_paragraph()

            level = len(heading_match.group(1))
            heading = heading_match.group(2).strip()

            heading_stack = {
                key: value
                for key, value in heading_stack.items()
                if key < level
            }

            heading_stack[level] = heading
            continue

        if not stripped:
            add_paragraph()
            continue

        paragraph_lines.append(line)

    # Process any content remaining at the end.
    if inside_code:
        add_code_block()

    add_paragraph()

    return units


# --------------------------------------------------
# Creating chunks
# --------------------------------------------------

def _join_units(units: list[_TextUnit]) -> str:
    return "\n\n".join(unit.text for unit in units)


def _build_chunks(
    units: list[_TextUnit],
    config: ChunkConfig
) -> list[tuple[str, HeadingPath, str]]:
    """Group related text units without exceeding the size limit."""

    chunks = []
    current_units = []
    current_path = None
    current_overlap = ""

    for unit in units:

        # Keep different heading sections separate.
        if current_units and unit.heading_path != current_path:
            chunks.append(
                (_join_units(current_units), current_path, current_overlap)
            )
            current_units = []
            current_overlap = ""

        candidate_units = current_units + [unit]
        candidate_text = _join_units(candidate_units)

        if (
            current_units
            and estimate_tokens(candidate_text) > config.chunk_size
        ):
            chunks.append(
                (_join_units(current_units), current_path, current_overlap)
            )

            overlap_units = []
            overlap_size = 0

            for previous in reversed(current_units):
                size = estimate_tokens(previous.text)
                remaining = config.chunk_overlap - overlap_size

                if previous.is_code:
                    if size > remaining:
                        break

                    overlap_units.insert(0, previous)
                    overlap_size += size
                    continue

                if size <= remaining:
                    overlap_units.insert(0, previous)
                    overlap_size += size
                    continue

                suffix = _text_suffix_within_token_budget(
                    previous.text,
                    remaining,
                )
                if suffix:
                    overlap_units.insert(
                        0,
                        _TextUnit(suffix, previous.heading_path),
                    )
                    overlap_size += estimate_tokens(suffix)
                break

            while (
                overlap_units
                and estimate_tokens(_join_units(overlap_units))
                > config.chunk_overlap
            ):
                overlap_units.pop(0)

            current_units = overlap_units + [unit]
            current_overlap = _join_units(overlap_units)

            # Remove overlap if it prevents the new chunk from fitting.
            while (
                len(current_units) > 1
                and estimate_tokens(_join_units(current_units))
                > config.chunk_size
            ):
                current_units.pop(0)
                current_overlap = _join_units(current_units[:-1])

        else:
            current_units = candidate_units

        current_path = unit.heading_path

    if current_units:
        chunks.append(
            (_join_units(current_units), current_path, current_overlap)
        )

    return chunks


def _merge_trailing_chunk(
    chunks: list[tuple[str, HeadingPath, str]],
    config: ChunkConfig
) -> list[tuple[str, HeadingPath, str]]:
    """Merge a small final chunk when the size limit allows it."""

    if len(chunks) < 2:
        return chunks

    previous_text, previous_path, previous_overlap = chunks[-2]
    last_text, last_path, last_overlap = chunks[-1]

    if previous_path != last_path:
        return chunks

    new_text = last_text[len(last_overlap):]
    if new_text.startswith("\n\n"):
        new_text = new_text[2:]

    if estimate_tokens(new_text) >= config.min_chunk_size:
        return chunks

    merged_text = f"{previous_text}\n\n{new_text}"

    if estimate_tokens(merged_text) <= config.chunk_size:
        chunks[-2] = (merged_text, previous_path, previous_overlap)
        chunks.pop()

    return chunks


# --------------------------------------------------
# Public function
# --------------------------------------------------

def chunk(
    document: SourceDocument,
    config: ChunkConfig
) -> list[TextChunk]:
    """
    Split a source document into ordered, searchable chunks.

    Returns an empty list when the document contains no text.
    """

    if not document.text or not document.text.strip():
        return []

    units = _parse_document(document, config)

    if not units:
        return []

    chunks = _build_chunks(units, config)
    chunks = _merge_trailing_chunk(chunks, config)

    result = []

    for index, (text, heading_path, _) in enumerate(chunks):
        result.append(
            TextChunk(
                index=index,
                text=text,
                heading_path=heading_path,
                page_range=document.page_range,
                token_estimate=estimate_tokens(text),
                content_hash=generate_hash(text),
                embedding_text=_create_embedding_text(
                    text,
                    heading_path
                ),
            )
        )

    return result
