
import asyncio
import importlib.util
import sys
from io import BytesIO
from pathlib import Path

import pytest
from pypdf import PdfWriter
from pypdf.generic import (
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
)


BACKEND_PATH = Path(__file__).resolve().parents[1]
EXTRACTOR_PATH = BACKEND_PATH / "services" / "pdf_extractor.py"

if str(BACKEND_PATH) not in sys.path:
    sys.path.insert(0, str(BACKEND_PATH))

SERVICES_PATH = BACKEND_PATH / "services"
if str(SERVICES_PATH) not in sys.path:
    sys.path.insert(0, str(SERVICES_PATH))

spec = importlib.util.spec_from_file_location(
    "pdf_extractor_under_test",
    EXTRACTOR_PATH,
)

pdf_extractor = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = pdf_extractor
spec.loader.exec_module(pdf_extractor)

CorruptPdfError = pdf_extractor.CorruptPdfError
NoExtractableTextError = pdf_extractor.NoExtractableTextError
PdfLimitExceededError = pdf_extractor.PdfLimitExceededError
PdfTimeoutError = pdf_extractor.PdfTimeoutError
EncryptedPdfError = pdf_extractor.EncryptedPdfError
extract_pdf_text = pdf_extractor.extract_pdf_text


def make_pdf():
    writer = PdfWriter()
    writer.add_blank_page(width=300, height=300)

    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def make_text_pdf():
    writer = PdfWriter()

    for text in (b"Hello PDF", b"Second page text"):
        page = writer.add_blank_page(width=300, height=300)

        font = DictionaryObject({
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        })

        fonts = DictionaryObject({
            NameObject("/F1"): writer._add_object(font)
        })

        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): fonts
        })

        stream = DecodedStreamObject()
        stream.set_data(
            b"BT /F1 12 Tf 20 100 Td (" + text + b") Tj ET"
        )

        page[NameObject("/Contents")] = writer._add_object(stream)

    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def test_extracts_text_and_preserves_page_numbers():
    pages = asyncio.run(extract_pdf_text(make_text_pdf()))

    assert len(pages) == 2
    assert pages[0].page_number == 1
    assert pages[1].page_number == 2
    assert "Hello PDF" in pages[0].text
    assert "Second page text" in pages[1].text


def test_rejects_encrypted_pdf():
    writer = PdfWriter()
    writer.add_blank_page(width=300, height=300)
    writer.encrypt("test-password")

    output = BytesIO()
    writer.write(output)

    with pytest.raises(EncryptedPdfError):
        asyncio.run(extract_pdf_text(output.getvalue()))


def test_rejects_corrupt_pdf():
    with pytest.raises(CorruptPdfError):
        asyncio.run(extract_pdf_text(b"not a PDF"))


def test_rejects_empty_pdf():
    with pytest.raises(CorruptPdfError):
        asyncio.run(extract_pdf_text(b""))


def test_rejects_file_over_size_limit():
    with pytest.raises(PdfLimitExceededError):
        asyncio.run(extract_pdf_text(b"123456", max_bytes=5))


def test_rejects_zero_size_limit():
    with pytest.raises(ValueError):
        asyncio.run(extract_pdf_text(make_pdf(), max_bytes=0))


def test_rejects_zero_page_limit():
    with pytest.raises(ValueError):
        asyncio.run(extract_pdf_text(make_pdf(), max_pages=0))


def test_rejects_pdf_over_page_limit():
    with pytest.raises(PdfLimitExceededError):
        asyncio.run(
            extract_pdf_text(
                make_text_pdf(),
                max_pages=1,
            )
        )


def test_rejects_pdf_without_extractable_text():
    with pytest.raises(NoExtractableTextError):
        asyncio.run(extract_pdf_text(make_pdf()))


def test_timeout_raises_typed_error(tmp_path):
    slow_worker = tmp_path / "slow_worker.py"
    slow_worker.write_text(
        "import time\n"
        "time.sleep(2)\n",
        encoding="utf-8",
    )

    with pytest.raises(PdfTimeoutError):
        asyncio.run(
            extract_pdf_text(
                make_pdf(),
                timeout_seconds=0.2,
                _worker_path=slow_worker,
            )
        )
