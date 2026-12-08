import hmac
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app


def test_assistant_rejects_request_without_service_key():
    with patch(
        "backend.utils.service_auth.AI_SERVICE_KEY",
        "test-secret",
    ):
        client = TestClient(create_app())

        response = client.post(
            "/assistant/chat",
            json={
                "message": "Hello",
                "context": "Beginner student",
            },
        )

    assert response.status_code == 401


def test_assistant_rejects_invalid_service_key():
    with patch(
        "backend.utils.service_auth.AI_SERVICE_KEY",
        "test-secret",
    ), patch(
        "backend.api.v1.endpoints.assistant.generate_assistant_response"
    ) as assistant_handler:
        client = TestClient(create_app())

        response = client.post(
            "/assistant/chat",
            headers={"x-service-key": "wrong-secret"},
            json={
                "message": "Hello",
                "context": "Beginner student",
            },
        )

    assert response.status_code == 401
    assistant_handler.assert_not_called()


def test_assistant_accepts_valid_service_key():
    with patch(
        "backend.utils.service_auth.AI_SERVICE_KEY",
        "test-secret",
    ), patch(
        "backend.api.v1.endpoints.assistant.generate_assistant_response",
        return_value={
            "reply": "Hello! How can I help?",
            "route": None,
            "error": None,
        },
    ):
        client = TestClient(create_app())

        response = client.post(
            "/assistant/chat",
            headers={"x-service-key": "test-secret"},
            json={
                "message": "Hello",
                "context": "Beginner student",
            },
        )

    assert response.status_code == 200
    assert response.json()["reply"] == "Hello! How can I help?"


def test_service_key_uses_constant_time_comparison():
    original_compare_digest = hmac.compare_digest

    with patch(
        "backend.utils.service_auth.AI_SERVICE_KEY",
        "test-secret",
    ), patch(
        "backend.utils.service_auth.hmac.compare_digest",
        wraps=original_compare_digest,
    ) as compare_digest, patch(
        "backend.api.v1.endpoints.assistant.generate_assistant_response",
        return_value={
            "reply": "Hello! How can I help?",
            "route": None,
            "error": None,
        },
    ):
        client = TestClient(create_app())

        response = client.post(
            "/assistant/chat",
            headers={"x-service-key": "test-secret"},
            json={
                "message": "Hello",
                "context": "Beginner student",
            },
        )

    assert response.status_code == 200
    compare_digest.assert_called_once_with("test-secret", "test-secret")


@pytest.mark.parametrize(
    "service_key",
    [
        None,
        "",
        "   ",
        "your_internal_ai_service_key",
        "YOUR_INTERNAL_AI_SERVICE_KEY",
    ],
)
def test_startup_rejects_missing_or_placeholder_rag_service_key(service_key):
    with patch("backend.config.RAG_ENABLED", True), patch(
        "backend.config.AI_SERVICE_KEY", service_key
    ), patch("backend.main.check_ffmpeg", return_value=None):
        with pytest.raises(ValueError, match="AI_SERVICE_KEY"):
            with TestClient(create_app()):
                pass
