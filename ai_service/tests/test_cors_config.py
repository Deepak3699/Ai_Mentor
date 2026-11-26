
import importlib
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def import_config(monkeypatch, app_env="development", allowed_origins=None):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("GROQ_API_KEY", "")
    monkeypatch.setenv("APP_ENV", app_env)

    if allowed_origins is None:
        monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)
    else:
        monkeypatch.setenv("ALLOWED_ORIGINS", allowed_origins)

    sys.modules.pop("config", None)
    return importlib.import_module("config")


def test_development_uses_safe_localhost_defaults(monkeypatch):
    config = import_config(monkeypatch)

    assert config.parse_allowed_origins(None, "development") == [
        "http://localhost:5173",
        "http://localhost:5174",
    ]


def test_accepts_multiple_explicit_origins(monkeypatch):
    config = import_config(monkeypatch)

    origins = config.parse_allowed_origins(
        "https://example.com,https://admin.example.com",
        "production",
    )

    assert origins == [
        "https://example.com",
        "https://admin.example.com",
    ]


def test_normalizes_and_removes_duplicate_origins(monkeypatch):
    config = import_config(monkeypatch)

    origins = config.parse_allowed_origins(
        "HTTPS://Example.COM/,https://example.com",
        "production",
    )

    assert origins == ["https://example.com"]


@pytest.mark.parametrize(
    "value",
    [
        "*",
        "ftp://example.com",
        "https://example.com/path",
        "https://example.com?query=1",
        "https://",
        "https://example.com:invalid",
    ],
)
def test_rejects_invalid_origins(monkeypatch, value):
    config = import_config(monkeypatch)

    with pytest.raises(ValueError):
        config.parse_allowed_origins(value, "production")


def test_production_requires_explicit_origins(monkeypatch):
    config = import_config(monkeypatch)

    with pytest.raises(ValueError, match="ALLOWED_ORIGINS"):
        config.parse_allowed_origins(None, "production")
