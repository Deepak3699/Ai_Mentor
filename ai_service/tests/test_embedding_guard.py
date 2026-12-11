from __future__ import annotations

import logging
import math
import sys
from types import SimpleNamespace
from contextlib import contextmanager
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import backend.config as config
import backend.main as main_module
from backend.services import embedding_guard
from backend.services.embedding_guard import (
    EmbeddingDimensionError,
    EmbeddingSchemaMismatchError,
    assert_embedding_dimension,
    assert_embeddings_dimensions,
    build_retrieval_model_filter,
    count_mismatched_embedding_rows,
    embed_documents_guarded,
    embed_query_guarded,
    filter_rows_by_embedding_model,
    parse_vector_dimensions,
    prepare_chunk_embedding_fields,
    prepare_chunk_row_for_storage,
    read_embedding_column_dimension,
    report_mismatched_embedding_rows,
    run_startup_schema_guard,
    validate_embedding_schema,
)


class FakeCursor:
    """In-memory fake DB cursor simulating catalog and count queries."""

    def __init__(self, column_type: str | None = "vector(768)", counts=(0, 0)):
        self.column_type = column_type
        self.counts = counts
        self.executed: list[tuple[str, tuple]] = []
        self._last_row = None
        self.closed = False

    def execute(self, query: str, params=()):
        self.executed.append((query, tuple(params)))
        if "pg_catalog.pg_attribute" in query:
            self._last_row = (self.column_type,) if self.column_type is not None else None
        elif "IS DISTINCT FROM" in query:
            self._last_row = self.counts
        else:
            self._last_row = None

    def fetchone(self):
        return self._last_row

    def close(self):
        self.closed = True


class FakeConnection:
    """In-memory fake DB connection wrapping FakeCursor."""

    def __init__(self, cursor: FakeCursor):
        self._cursor = cursor

    def cursor(self):
        return self._cursor


class FakeEmbeddingProvider:
    """Stub embedding provider returning configurable vectors."""

    def __init__(self, doc_vectors=None, query_vector=None):
        self._doc_vectors = doc_vectors
        self._query_vector = query_vector

    def embed_documents(self, texts):
        if self._doc_vectors is not None:
            return self._doc_vectors
        return [[0.1] * 4 for _ in texts]

    def embed_query(self, text):
        return self._query_vector


# ---------------------------------------------------------------------------
# 1. Catalog reading & startup schema validation
# ---------------------------------------------------------------------------


def test_parse_vector_dimensions_handles_qualified_and_invalid_types():
    assert parse_vector_dimensions("vector(768)") == 768
    assert parse_vector_dimensions("public.vector(1536)") == 1536

    for bad_type in (None, "", "vector", "text", "double precision[]", "vector(0)"):
        with pytest.raises(EmbeddingSchemaMismatchError):
            parse_vector_dimensions(bad_type)


def test_read_embedding_column_dimension_reads_catalog_and_handles_missing():
    cursor = FakeCursor(column_type="vector(768)")
    conn = FakeConnection(cursor)
    assert read_embedding_column_dimension(conn) == 768
    assert cursor.closed is True
    assert len(cursor.executed) == 1

    missing_conn = FakeConnection(FakeCursor(column_type=None))
    with pytest.raises(EmbeddingSchemaMismatchError, match="CourseChunks.embedding"):
        read_embedding_column_dimension(missing_conn)


def test_validate_embedding_schema_fails_when_dimensions_differ():
    conn = FakeConnection(FakeCursor(column_type="vector(1536)"))
    with pytest.raises(EmbeddingSchemaMismatchError) as exc_info:
        validate_embedding_schema(
            conn,
            configured_dimensions=768,
            configured_model="text-embedding-004",
        )

    message = str(exc_info.value)
    assert "768" in message
    assert "1536" in message
    assert "CourseChunks.embedding" in message


@pytest.mark.parametrize("bad_dim", [2001, 3072])
def test_validate_embedding_schema_rejects_dimensions_over_2000(bad_dim):
    conn = FakeConnection(FakeCursor(column_type=f"vector({bad_dim})"))
    with pytest.raises(EmbeddingSchemaMismatchError, match="2000"):
        validate_embedding_schema(
            conn,
            configured_dimensions=bad_dim,
            configured_model="text-embedding-004",
        )

    # Column exceeding 2000 also fails even if configured dim is <= 2000
    with pytest.raises(EmbeddingSchemaMismatchError, match="2000"):
        validate_embedding_schema(
            conn,
            configured_dimensions=768,
            configured_model="text-embedding-004",
        )


def test_startup_guard_skipped_when_rag_disabled(monkeypatch):
    monkeypatch.setattr(config, "RAG_ENABLED", False)
    called = False

    def fail_if_called():
        nonlocal called
        called = True
        return FakeConnection(FakeCursor())

    result = run_startup_schema_guard(connection_provider=fail_if_called)
    assert result is None
    assert called is False


def test_startup_guard_supports_context_manager_connection(monkeypatch):
    monkeypatch.setattr(config, "RAG_ENABLED", True)
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 768)
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "text-embedding-004")

    exited = False

    @contextmanager
    def get_cm():
        nonlocal exited
        try:
            yield FakeConnection(FakeCursor(column_type="vector(768)", counts=(10, 2)))
        finally:
            exited = True

    result = run_startup_schema_guard(connection_provider=get_cm)
    assert exited is True
    assert result is not None
    assert result.schema_dimensions == 768
    assert result.mismatched_rows == 2
    assert result.total_rows == 10


def test_app_lifespan_fails_startup_on_dimension_mismatch(monkeypatch):
    monkeypatch.setattr(main_module, "check_ffmpeg", lambda: None)
    monkeypatch.setattr(main_module, "validate_rag_service_key", lambda: None, raising=False)
    monkeypatch.setattr(config, "RAG_ENABLED", True)
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 768)
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "text-embedding-004")
    monkeypatch.setattr(
        embedding_guard,
        "get_startup_db_connection",
        lambda: FakeConnection(FakeCursor(column_type="vector(1536)")),
    )

    app = main_module.create_app()
    with pytest.raises(EmbeddingSchemaMismatchError, match="1536"):
        with TestClient(app):
            pass


def test_app_lifespan_succeeds_and_records_mismatched_rows_without_failing(
    monkeypatch, caplog
):
    monkeypatch.setattr(main_module, "check_ffmpeg", lambda: None)
    monkeypatch.setattr(main_module, "validate_rag_service_key", lambda: None, raising=False)
    monkeypatch.setattr(config, "RAG_ENABLED", True)
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 768)
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "text-embedding-004")
    monkeypatch.setattr(
        embedding_guard,
        "get_startup_db_connection",
        lambda: FakeConnection(FakeCursor(column_type="vector(768)", counts=(25, 4))),
    )

    app = main_module.create_app()
    with caplog.at_level(logging.INFO, logger=embedding_guard.logger.name):
        with TestClient(app):
            assert app.state.rag_schema_guard.mismatched_rows == 4
            assert app.state.rag_schema_guard.total_rows == 25

    assert "4 of 25 rows" in caplog.text


def test_app_lifespan_fails_when_rag_enabled_without_db_connection(monkeypatch):
    monkeypatch.setattr(main_module, "check_ffmpeg", lambda: None)
    monkeypatch.setattr(main_module, "validate_rag_service_key", lambda: None, raising=False)
    monkeypatch.setattr(config, "RAG_ENABLED", True)
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 768)
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "text-embedding-004")
    monkeypatch.setattr(embedding_guard, "get_startup_db_connection", lambda: None)

    app = main_module.create_app()
    with pytest.raises(EmbeddingSchemaMismatchError, match="no database connection"):
        with TestClient(app):
            pass


def test_startup_connection_requires_a_database_url_without_exposing_it(monkeypatch):
    monkeypatch.setattr(config, "RAG_DATABASE_URL", None)

    with pytest.raises(EmbeddingSchemaMismatchError, match="RAG_DATABASE_URL") as exc:
        with embedding_guard.get_startup_db_connection():
            pass

    assert "postgresql://" not in str(exc.value)


def test_startup_connection_uses_psycopg_and_closes_connection(monkeypatch):
    database_url = "postgresql://user:secret@localhost/test"
    closed = []
    connection = SimpleNamespace(close=lambda: closed.append(True))
    psycopg = SimpleNamespace(connect=lambda url: connection if url == database_url else None)
    monkeypatch.setattr(config, "RAG_DATABASE_URL", database_url)
    monkeypatch.setitem(sys.modules, "psycopg", psycopg)

    with embedding_guard.get_startup_db_connection() as actual_connection:
        assert actual_connection is connection

    assert closed == [True]


# ---------------------------------------------------------------------------
# 2. Vector length assertion before storage or query
# ---------------------------------------------------------------------------


def test_assert_embedding_dimension_accepts_valid_vector(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 4)
    vec = assert_embedding_dimension((1, 2.5, 0, -0.5))
    assert vec == [1.0, 2.5, 0.0, -0.5]


@pytest.mark.parametrize(
    "bad_vector",
    [
        [],
        [0.1, 0.2, 0.3],
        [0.1, 0.2, 0.3, 0.4, 0.5],
        None,
        "0.1,0.2,0.3,0.4",
        [True, False, 1.0, 0.0],
        [0.1, float("nan"), 0.3, 0.4],
        [0.1, math.inf, 0.3, 0.4],
    ],
)
def test_assert_embedding_dimension_rejects_invalid_vectors(monkeypatch, bad_vector):
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 4)
    with pytest.raises(EmbeddingDimensionError):
        assert_embedding_dimension(bad_vector)


def test_embed_guards_reject_wrong_length_before_reaching_database(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 4)
    db_writes = []

    def store_vectors(vectors):
        db_writes.append(vectors)

    bad_doc_provider = FakeEmbeddingProvider(doc_vectors=[[0.1, 0.2, 0.3]])
    with pytest.raises(EmbeddingDimensionError, match="expected 4 dimensions, got 3"):
        validated = embed_documents_guarded(bad_doc_provider, ["secret chunk text"])
        store_vectors(validated)

    bad_query_provider = FakeEmbeddingProvider(query_vector=[0.1, 0.2, 0.3, 0.4, 0.5])
    with pytest.raises(EmbeddingDimensionError, match="expected 4 dimensions, got 5"):
        validated_q = embed_query_guarded(bad_query_provider, "secret user query")
        store_vectors(validated_q)

    assert db_writes == []


def test_embed_documents_guarded_rejects_mismatched_vector_count(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 4)
    provider = FakeEmbeddingProvider(doc_vectors=[[0.1, 0.2, 0.3, 0.4]])
    with pytest.raises(EmbeddingDimensionError, match="count mismatch"):
        embed_documents_guarded(provider, ["chunk 1", "chunk 2"])


def test_assert_embeddings_dimensions_validates_all_items(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 3)
    with pytest.raises(EmbeddingDimensionError, match="document embedding\\[1\\]"):
        assert_embeddings_dimensions([[0.1, 0.2, 0.3], [0.1, 0.2]])


# ---------------------------------------------------------------------------
# 3. Row metadata & retrieval model filter helper (CODE-21)
# ---------------------------------------------------------------------------


def test_prepare_chunk_row_records_model_and_dimensions(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "gemini-embedding-001")
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 3)

    fields = prepare_chunk_embedding_fields([0.1, 0.2, 0.3])
    assert fields == {
        "embedding": [0.1, 0.2, 0.3],
        "embeddingModel": "gemini-embedding-001",
        "embeddingDimensions": 3,
    }

    row = prepare_chunk_row_for_storage(
        {
            "courseId": 12,
            "sourceKey": "lesson-5",
            "embedding": (1, 0, -1),
        }
    )
    assert row["embeddingModel"] == "gemini-embedding-001"
    assert row["embeddingDimensions"] == 3
    assert row["embedding"] == [1.0, 0.0, -1.0]


def test_prepare_chunk_row_rejects_mismatched_model_or_dimensions(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "gemini-embedding-001")
    monkeypatch.setattr(config, "RAG_EMBEDDING_DIMENSIONS", 3)

    with pytest.raises(EmbeddingSchemaMismatchError):
        prepare_chunk_row_for_storage(
            {
                "embedding": [0.1, 0.2, 0.3],
                "embeddingModel": "text-embedding-004",
            }
        )

    with pytest.raises(EmbeddingDimensionError):
        prepare_chunk_row_for_storage(
            {
                "embedding": [0.1, 0.2, 0.3],
                "embeddingDimensions": 768,
            }
        )


def test_retrieval_filter_helper_excludes_other_models(monkeypatch):
    monkeypatch.setattr(config, "RAG_EMBEDDING_MODEL", "gemini-embedding-001")

    sql_clause, params = build_retrieval_model_filter(table_alias="cc")
    assert sql_clause == '"cc"."embeddingModel" = %s'
    assert params == ("gemini-embedding-001",)

    rows = [
        {"id": 1, "embeddingModel": "gemini-embedding-001", "score": 0.95},
        {"id": 2, "embeddingModel": "text-embedding-004", "score": 0.99},
        {"id": 3, "embeddingModel": None, "score": 0.98},
        {"id": 4, "score": 0.97},
        {"id": 5, "embeddingModel": "gemini-embedding-001", "score": 0.88},
    ]
    filtered = filter_rows_by_embedding_model(rows)
    assert [row["id"] for row in filtered] == [1, 5]


def test_retrieval_sql_filter_rejects_unsafe_identifiers():
    with pytest.raises(ValueError):
        build_retrieval_model_filter(
            configured_model="text-embedding-004",
            table_alias="cc; DROP TABLE CourseChunks;--",
        )


# ---------------------------------------------------------------------------
# 4. Mismatched-model row reporting (non-failing & content-free)
# ---------------------------------------------------------------------------


def test_report_mismatched_rows_returns_count_and_logs_without_content(caplog):
    conn = FakeConnection(FakeCursor(counts=(100, 17)))
    with caplog.at_level(logging.INFO, logger=embedding_guard.logger.name):
        report = report_mismatched_embedding_rows(
            conn,
            configured_model="gemini-embedding-001",
        )

    assert report.total_rows == 100
    assert report.mismatched_rows == 17
    assert report.configured_model == "gemini-embedding-001"
    assert "17 of 100 rows" in caplog.text

    # Zero mismatched rows logs informational summary without warning
    zero_conn = FakeConnection(FakeCursor(counts=(50, 0)))
    caplog.clear()
    with caplog.at_level(logging.INFO, logger=embedding_guard.logger.name):
        zero_report = count_mismatched_embedding_rows(
            zero_conn,
            configured_model="gemini-embedding-001",
        )
        assert zero_report.mismatched_rows == 0
        report_mismatched_embedding_rows(
            zero_conn,
            configured_model="gemini-embedding-001",
        )
    assert "0 mismatched rows out of 50 rows" in caplog.text

