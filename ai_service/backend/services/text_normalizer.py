import re
import unicodedata


def normalize_text(text: str) -> str:
    """Normalize extracted text while preserving indentation and code fences."""
    if not isinstance(text, str):
        raise TypeError("text must be a string")

    text = unicodedata.normalize("NFC", text)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = "".join(
        char for char in text
        if char in "\n\t" or unicodedata.category(char) != "Cc"
    )

    lines = text.split("\n")
    result = []
    in_code_fence = False

    for line in lines:
        if line.lstrip().startswith("```"):
            in_code_fence = not in_code_fence
            result.append(line.rstrip())
        elif in_code_fence:
            result.append(line)
        else:
            result.append(line.rstrip())

    text = "\n".join(result)
    text = re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", text)
    return text.strip()
