from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app


@pytest.fixture
def client():
    with patch("backend.main.check_ffmpeg", return_value=None):
        with TestClient(create_app()) as test_client:
            yield test_client


def test_chunk_text_requires_service_authentication(client):
    with patch("backend.utils.service_auth.AI_SERVICE_KEY", "test-service-key"):
        response = client.post(
            "/chunk-text",
            json={"text": "# Python\n\nVariables store values."},
        )

    assert response.status_code == 401


def test_chunk_text_returns_deterministic_structured_chunks(client):
    request = {
        "text": (
            "# Python Fundamentals\n\n"
            "Learn Python fundamentals, including variables, functions, "
            "and core programming concepts.\n\n"
            "## Variables\nVariables store values.\n\n"
            "## Functions\nFunctions let you reuse code."
        ),
        "course": "Python Fundamentals",
        "module": "Programming",
        "lesson": "Core Concepts",
        "page_range": [1, 2],
    }

    with patch("backend.utils.service_auth.AI_SERVICE_KEY", "test-service-key"), patch(
        "backend.api.v1.endpoints.chunking.RAG_CHUNK_SIZE", 100
    ), patch("backend.api.v1.endpoints.chunking.RAG_CHUNK_OVERLAP", 0):
        headers = {"x-service-key": "test-service-key"}
        first = client.post("/chunk-text", json=request, headers=headers)
        second = client.post("/chunk-text", json=request, headers=headers)

    assert first.status_code == 200
    first_body = first.json()
    assert first_body == second.json()
    assert first_body["chunk_count"] == 3
    assert [item["index"] for item in first_body["chunks"]] == [0, 1, 2]
    assert all(item["page_range"] == [1, 2] for item in first_body["chunks"])
    assert all(
        item["heading_path"]["course"] == "Python Fundamentals"
        and item["heading_path"]["module"] == "Programming"
        and item["heading_path"]["lesson"] == "Core Concepts"
        for item in first_body["chunks"]
    )
    assert [item["heading_path"]["headings"] for item in first_body["chunks"]] == [
        ["Python Fundamentals"],
        ["Python Fundamentals", "Variables"],
        ["Python Fundamentals", "Functions"],
    ]
    assert all(len(item["content_hash"]) == 64 for item in first_body["chunks"])


def test_chunk_text_rejects_out_of_order_page_range(client):
    with patch("backend.utils.service_auth.AI_SERVICE_KEY", "test-service-key"):
        response = client.post(
            "/chunk-text",
            headers={"x-service-key": "test-service-key"},
            json={"text": "Test text", "page_range": [3, 2]},
        )

    assert response.status_code == 422


def test_chunk_text_enforces_configured_upload_size(client):
    with patch("backend.utils.service_auth.AI_SERVICE_KEY", "test-service-key"), patch(
        "backend.api.v1.endpoints.chunking.RAG_MAX_UPLOAD_BYTES", 4
    ):
        response = client.post(
            "/chunk-text",
            headers={"x-service-key": "test-service-key"},
            json={"text": "Python"},
        )

    assert response.status_code == 413
