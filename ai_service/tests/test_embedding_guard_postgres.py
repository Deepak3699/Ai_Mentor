"""Optional PostgreSQL integration coverage for the embedding schema guard."""

from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import backend.config as config
from backend.services.embedding_guard import (
    EmbeddingSchemaMismatchError,
    run_startup_schema_guard,
)


def test_postgres_catalog_dimension_mismatch_fails_startup_guard(monkeypatch):
    database_url = os.getenv("RAG_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("Set RAG_TEST_DATABASE_URL to run the pgvector integration test.")

    psycopg = pytest.importorskip("psycopg")
    schema = f"rag_guard_test_{uuid.uuid4().hex}"
    identifier = psycopg.sql.Identifier(schema)

    with psycopg.connect(database_url) as connection:
        connection.execute("CREATE EXTENSION IF NOT EXISTS vector")
        connection.execute(psycopg.sql.SQL("CREATE SCHEMA {}").format(identifier))
        connection.execute(
            psycopg.sql.SQL("SET search_path TO {}, public").format(identifier)
        )
        connection.execute(
            'CREATE TABLE "CourseChunks" '
            '("embedding" vector(1536), "embeddingModel" text)'
        )

        monkeypatch.setattr(config, "RAG_ENABLED", True)
        monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 768)
        monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "gemini-embedding-001")
        with pytest.raises(EmbeddingSchemaMismatchError, match="1536"):
            run_startup_schema_guard(connection_provider=lambda: connection)

        connection.execute("SET search_path TO public")
        connection.execute(psycopg.sql.SQL("DROP SCHEMA {} CASCADE").format(identifier))


