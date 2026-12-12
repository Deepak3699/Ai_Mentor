import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from backend.extractors import (
    ExtractionFailedError,
    FileTooLargeError,
    TextExtractorRegistry,
    UnsupportedFormatError,
    extract_text,
    normalize_text,
)


def test_plain_text_extraction():
    result = extract_text(b"Hello World", "sample.txt")
    assert result.text == "Hello World"


def test_utf8_bom_is_removed():
    result = extract_text(b"\xef\xbb\xbfHello", "sample.txt")
    assert result.text == "Hello"


def test_crlf_line_endings_are_normalized():
    result = extract_text(b"Hello\r\nWorld", "sample.txt")
    assert result.text == "Hello\nWorld"


def test_control_characters_are_removed():
    assert normalize_text("Hello\x01World") == "HelloWorld"


def test_empty_file_is_supported():
    result = extract_text(b"", "empty.txt")
    assert result.text == ""


def test_very_long_single_line_is_supported():
    content = "A" * 100000
    result = extract_text(content.encode(), "long.txt")
    assert result.text == content


def test_markdown_headings_are_extracted():
    result = extract_text(b"# Title\n\n## Section", "notes.md")
    assert result.structure_hints["headings"] == [
        {"level": 1, "text": "Title"},
        {"level": 2, "text": "Section"},
    ]


@pytest.mark.parametrize(
    "code",
    [
        "```python\n\ndef hello():\n    print('hello')  \n\n```",
        "```javascript\n\nfunction hello() {\n    console.log('hello');  \n}\n\n```",
    ],
)
def test_fenced_code_blocks_are_preserved(code):
    assert normalize_text(code) == code


def test_markdown_heading_inside_code_fence_is_ignored():
    content = "```python\n# Not a heading\n```\n# Real heading"
    result = extract_text(content.encode(), "notes.md")
    assert result.structure_hints["headings"] == [
        {"level": 1, "text": "Real heading"}
    ]


def test_binary_file_renamed_as_txt_is_rejected():
    with pytest.raises(ExtractionFailedError):
        extract_text(b"\x89PNG\r\n\x1a\nbinary data", "image.txt")


def test_invalid_utf8_is_rejected():
    with pytest.raises(ExtractionFailedError):
        extract_text(b"\xff\xfe\xfa", "sample.txt")


def test_unsupported_extension_is_rejected():
    with pytest.raises(UnsupportedFormatError):
        extract_text(b"Hello", "sample.pdf")


def test_oversized_input_is_rejected_before_extraction():
    registry = TextExtractorRegistry(max_size=5)
    with pytest.raises(FileTooLargeError):
        registry.extract(b"123456", "sample.txt")


def test_content_type_does_not_override_file_validation():
    with pytest.raises(UnsupportedFormatError):
        extract_text(b"Hello", "sample.pdf", "text/plain")


def test_unicode_is_normalized_to_nfc():
    assert normalize_text("e\u0301") == "\u00e9"

def test_invalid_filename_raises_typed_error():
    registry = TextExtractorRegistry()
    with pytest.raises(UnsupportedFormatError):
        registry.extract(b"hello", None)


def test_non_utf8_encoding_is_rejected():
    with pytest.raises(ExtractionFailedError):
        extract_text("Hello".encode("utf-16"), "sample.txt")


def test_error_message_does_not_expose_file_content_or_path():
    secret = b"\xffconfidential document content"
    filename = "private/sample.txt"

    with pytest.raises(ExtractionFailedError) as error:
        extract_text(secret, filename)

    assert "confidential" not in str(error.value)
    assert "private" not in str(error.value)
    assert "sample.txt" not in str(error.value)