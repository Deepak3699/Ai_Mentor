import pytest

from text_normalizer import normalize_text


def test_normalizes_unicode_to_nfc():
    assert normalize_text("e\u0301") == "é"


def test_normalizes_line_endings():
    assert normalize_text("one\r\ntwo\rthree") == "one\ntwo\nthree"


def test_removes_control_characters():
    assert normalize_text("a\x00b\tc") == "ab\tc"


def test_collapses_multiple_blank_lines():
    assert normalize_text("one\n\n\n\ntwo") == "one\n\ntwo"


def test_trims_trailing_whitespace():
    assert normalize_text("one   \ntwo\t\n") == "one\ntwo"


def test_preserves_code_fence_indentation():
    text = "before\n```python\n    value = 1   \n```\nafter"
    expected = "before\n```python\n    value = 1   \n```\nafter"
    assert normalize_text(text) == expected


def test_rejects_non_string_input():
    with pytest.raises(TypeError):
        normalize_text(None)
