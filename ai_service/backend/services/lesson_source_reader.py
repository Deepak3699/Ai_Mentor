
import hashlib
from typing import Any

from backend.schemas.source_documents import SourceDocument


def _clean_text(value: Any) -> str:
    """Return cleaned text only when the value is a string."""
    if not isinstance(value, str):
        return ""
    return value.strip()


def render_lesson_content(
    introduction: Any,
    key_concepts: Any,
) -> str:
    """Render lesson content while excluding presentation-only fields."""
    sections = []

    intro = _clean_text(introduction)
    if intro:
        sections.append(intro)

    if isinstance(key_concepts, list):
        for concept in key_concepts:
            if not isinstance(concept, dict):
                continue

            title = _clean_text(concept.get("title"))
            description = _clean_text(concept.get("description"))

            if title and description:
                sections.append(f"{title}\n{description}")
            elif title:
                sections.append(title)
            elif description:
                sections.append(description)

    return "\n\n".join(sections)


def calculate_content_hash(text: str) -> str:
    """Calculate a deterministic SHA-256 hash for rendered content."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def build_source_document(lesson: dict) -> SourceDocument | None:
    """Convert one lesson record into a SourceDocument."""
    content = lesson.get("content")
    if not isinstance(content, dict):
        content = {}

    rendered_text = render_lesson_content(
        content.get("introduction"),
        content.get("keyConcepts"),
    )

    if not rendered_text:
        return None

    return SourceDocument(
        course_id=lesson["course_id"],
        course_title=lesson["course_title"],
        module_id=lesson["module_id"],
        module_title=lesson["module_title"],
        lesson_id=lesson["lesson_id"],
        lesson_title=lesson["lesson_title"],
        source_key=lesson["lesson_id"],
        text=rendered_text,
        content_hash=calculate_content_hash(rendered_text),
    )


def build_source_documents(
    lessons: list[dict],
) -> tuple[list[SourceDocument], int]:
    """Build source documents and count lessons without usable content."""
    documents = []
    skipped_count = 0

    for lesson in lessons:
        document = build_source_document(lesson)

        if document is None:
            skipped_count += 1
            continue

        documents.append(document)

    return documents, skipped_count
