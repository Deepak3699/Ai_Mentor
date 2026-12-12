import pytest

from backend.utils.text_chunker import (
    ChunkConfig,
    HeadingPath,
    SourceDocument,
    chunk,
    estimate_tokens,
    generate_hash,
)


def test_chunk_config_validation():
    with pytest.raises(ValueError, match="chunk_size"):
        ChunkConfig(chunk_size=0)
    with pytest.raises(ValueError, match="chunk_overlap"):
        ChunkConfig(chunk_size=100, chunk_overlap=100)
    with pytest.raises(ValueError, match="chunk_overlap"):
        ChunkConfig(chunk_size=100, chunk_overlap=-1)
    with pytest.raises(ValueError, match="min_chunk_size"):
        ChunkConfig(min_chunk_size=-1)


def test_estimate_tokens_and_hash_are_deterministic():
    assert estimate_tokens("") == 0
    assert estimate_tokens("hello") == 2
    assert generate_hash("hello") == generate_hash("hello")
    assert generate_hash("hello") != generate_hash("Hello")


def test_empty_document_produces_no_chunks():
    assert chunk(SourceDocument(text=""), ChunkConfig()) == []
    assert chunk(SourceDocument(text=" \n\t "), ChunkConfig()) == []


def test_chunks_track_markdown_heading_path_and_source_metadata():
    document = SourceDocument(
        text="# Course\n\n## Module\n\nLesson text.",
        course="Python",
        module="Basics",
        lesson="Variables",
        page_range=(4, 6),
    )

    chunks = chunk(document, ChunkConfig(chunk_size=500, chunk_overlap=0))

    assert len(chunks) == 1
    result = chunks[0]
    assert result.index == 0
    assert result.text == "Lesson text."
    assert result.heading_path == HeadingPath(
        course="Python",
        module="Basics",
        lesson="Variables",
        headings=("Course", "Module"),
    )
    assert result.page_range == (4, 6)
    assert result.token_estimate == estimate_tokens(result.text)
    assert result.content_hash == generate_hash(result.text)
    assert result.embedding_text == "Python > Basics > Variables > Course > Module\n\nLesson text."


def test_paragraphs_are_sized_and_separated_by_headings():
    document = SourceDocument(
        text="## Intro\n\none two\n\nthree four\n\n## Details\n\nfive six",
    )

    chunks = chunk(document, ChunkConfig(chunk_size=3, chunk_overlap=0, min_chunk_size=0))

    assert [item.text for item in chunks] == [
        "one two",
        "three four",
        "five six",
    ]
    assert [item.heading_path.headings for item in chunks] == [
        ("Intro",),
        ("Intro",),
        ("Details",),
    ]
    assert [item.index for item in chunks] == [0, 1, 2]


def test_fenced_code_is_preserved_as_a_unit():
    document = SourceDocument(text="## Code\n\n```python\nprint('one')\nprint('two')\n```")

    chunks = chunk(document, ChunkConfig(chunk_size=500, chunk_overlap=0))

    assert len(chunks) == 1
    assert chunks[0].text == "```python\nprint('one')\nprint('two')\n```"
    assert chunks[0].heading_path.headings == ("Code",)


def test_long_prose_chunks_include_bounded_overlap_without_exceeding_size():
    config = ChunkConfig(chunk_size=10, chunk_overlap=3, min_chunk_size=0)
    document = SourceDocument(
        text=" ".join(f"word{index:03d}" for index in range(60))
    )

    chunks = chunk(document, config)

    assert len(chunks) > 2
    assert all(item.token_estimate <= config.chunk_size for item in chunks)

    for previous, current in zip(chunks, chunks[1:]):
        previous_words = previous.text.split()
        current_words = current.text.split()
        overlap_words = next(
            (
                size
                for size in range(
                    min(len(previous_words), len(current_words)),
                    0,
                    -1,
                )
                if previous_words[-size:] == current_words[:size]
            ),
            0,
        )

        assert overlap_words > 0
        overlap_text = " ".join(current_words[:overlap_words])
        assert estimate_tokens(overlap_text) <= config.chunk_overlap


def test_chunking_is_ordered_and_does_not_repeat_across_headings():
    document = SourceDocument(
        text="# One\n\nFirst paragraph.\n\n# Two\n\nSecond paragraph.",
    )

    chunks = chunk(document, ChunkConfig(chunk_size=500, chunk_overlap=50))

    assert [item.text for item in chunks] == [
        "First paragraph.",
        "Second paragraph.",
    ]
    assert [item.heading_path.headings for item in chunks] == [
        ("One",),
        ("Two",),
    ]