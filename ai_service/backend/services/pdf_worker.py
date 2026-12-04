
from __future__ import annotations

import json
import sys
from io import BytesIO

from pypdf import PdfReader
from pypdf.errors import PdfReadError


def main() -> int:
    try:
        max_pages = int(sys.argv[1])
        pdf_bytes = sys.stdin.buffer.read()

        reader = PdfReader(BytesIO(pdf_bytes), strict=False)

        if reader.is_encrypted:
            print(json.dumps({
                "error": "encrypted",
                "message": "Password-protected PDFs are not supported.",
            }))
            return 0

        if len(reader.pages) > max_pages:
            print(json.dumps({
                "error": "page_limit",
                "message": "PDF exceeds the maximum page limit.",
            }))
            return 0

        pages = []

        for number, page in enumerate(reader.pages, start=1):
            pages.append({
                "page_number": number,
                "text": page.extract_text() or "",
            })

        if not any(page["text"].strip() for page in pages):
            print(json.dumps({
                "error": "no_text",
                "message": "PDF contains no extractable text.",
            }))
            return 0

        print(json.dumps({"pages": pages}))
        return 0

    except (PdfReadError, EOFError, ValueError, KeyError, IndexError) as exc:
        print(json.dumps({
            "error": "corrupt",
            "message": str(exc),
        }))
        return 0

    except Exception as exc:
        print(json.dumps({
            "error": "corrupt",
            "message": str(exc),
        }))
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
