from backend.services.lesson_source_reader import (
    calculate_content_hash,
    render_lesson_content,
)


def test_renders_introduction_and_key_concepts():
    result = render_lesson_content(
        "Introduction",
        [
            {
                "title": "Python",
                "description": "A programming language",
                "bgColor": "red",
                "borderColor": "blue",
            }
        ],
    )

    assert result == (
        "Introduction\n\n"
        "Python\n"
        "A programming language"
    )


def test_ignores_malformed_key_concepts():
    result = render_lesson_content(
        "Introduction",
        ["invalid", None, 123, {"unknown": "value"}],
    )

    assert result == "Introduction"


def test_handles_null_and_empty_content():
    assert render_lesson_content(None, None) == ""
    assert render_lesson_content("", []) == ""
    assert render_lesson_content("   ", []) == ""


def test_renders_concepts_without_introduction():
    result = render_lesson_content(
        None,
        [{"title": "Databases", "description": "Store information"}],
    )

    assert result == "Databases\nStore information"


def test_ignores_non_string_values():
    result = render_lesson_content(
        123,
        [{"title": 456, "description": None}],
    )

    assert result == ""


def test_content_hash_is_deterministic():
    text = "Introduction\n\nPython\nA programming language"

    first_hash = calculate_content_hash(text)
    second_hash = calculate_content_hash(text)

    assert first_hash == second_hash
    assert len(first_hash) == 64


def test_different_content_produces_different_hashes():
    first_hash = calculate_content_hash("Python")
    second_hash = calculate_content_hash("Java")

    assert first_hash != second_hash
def test_build_source_documents_counts_skipped_lessons():
    from backend.services.lesson_source_reader import build_source_documents

    lessons = [
        {
            "course_id": 1,
            "course_title": "Python",
            "module_id": 2,
            "module_title": "Basics",
            "lesson_id": 3,
            "lesson_title": "Valid lesson",
            "content": {"introduction": "Learn Python"},
        },
        {
            "course_id": 1,
            "course_title": "Python",
            "module_id": 2,
            "module_title": "Basics",
            "lesson_id": 4,
            "lesson_title": "Empty lesson",
            "content": None,
        },
    ]

    documents, skipped_count = build_source_documents(lessons)

    assert len(documents) == 1
    assert skipped_count == 1
    assert documents[0].lesson_id == 3
def test_build_source_document_handles_malformed_content():
    from backend.services.lesson_source_reader import build_source_document

    lesson = {
        "course_id": 1,
        "course_title": "Python",
        "module_id": 2,
        "module_title": "Basics",
        "lesson_id": 5,
        "lesson_title": "Malformed lesson",
        "content": "invalid content",
    }

    assert build_source_document(lesson) is None