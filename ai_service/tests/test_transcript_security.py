from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from backend.api.v1.endpoints import jobs
from backend.services.job_tracker import get_transcript_content


def test_get_transcript_content_reads_valid_filename(tmp_path):
    text_dir = tmp_path / "outputs" / "text"
    text_dir.mkdir(parents=True)

    filename = "python_basics_20261129_193000_12345678.txt"
    (text_dir / filename).write_text("Python lesson transcript", encoding="utf-8")

    result = get_transcript_content(str(tmp_path), filename)

    assert result == {"content": "Python lesson transcript"}


def test_get_transcript_content_returns_not_found_for_missing_file(tmp_path):
    result = get_transcript_content(
        str(tmp_path),
        "python_basics_20261129_193000_12345678.txt",
    )

    assert result == {"error": "Transcript not found"}


@pytest.mark.parametrize(
    "filename",
    [
        "../outside.txt",
        "..\\outside.txt",
        "/outside.txt",
        "C:\\outside.txt",
        "nested/lesson.txt",
        "nested\\lesson.txt",
        "lesson.pdf",
        "invalid filename.txt",
    ],
)
def test_get_transcript_content_rejects_invalid_filename(tmp_path, filename):
    with pytest.raises(ValueError):
        get_transcript_content(str(tmp_path), filename)
@pytest.fixture
def transcript_client(tmp_path, monkeypatch):
    app = FastAPI()
    app.include_router(jobs.router)
    monkeypatch.setattr(jobs, "BASE_DIR", str(tmp_path))

    text_dir = tmp_path / "outputs" / "text"
    text_dir.mkdir(parents=True)

    with TestClient(app) as client:
        yield client


def test_transcript_endpoint_returns_valid_transcript(
    transcript_client, tmp_path
):
    filename = "python_basics_20261129_193000_12345678.txt"
    text_dir = tmp_path / "outputs" / "text"
    (text_dir / filename).write_text("Transcript content", encoding="utf-8")

    response = transcript_client.get(f"/transcript/{filename}")

    assert response.status_code == 200
    assert response.json() == {"content": "Transcript content"}


def test_transcript_endpoint_rejects_unsupported_extension(
    transcript_client,
):
    response = transcript_client.get("/transcript/lesson.pdf")

    assert response.status_code == 422
