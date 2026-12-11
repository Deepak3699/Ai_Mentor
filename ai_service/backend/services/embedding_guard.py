"""Guards for embedding dimensions, schema alignment, and model isolation.

This module implements CODE-15 safeguards:
- Verify at startup (when RAG is enabled) that the database chunk table's
  ``vector(N)`` column dimension matches ``RAG_EMBEDDING_DIMENSIONS`` and does
  not exceed the pgvector HNSW limit of 2,000 dimensions.
- Assert vector lengths before storage or similarity-search queries so
  wrong-length vectors fail fast before reaching the database.
- Enforce per-row embedding model and dimension metadata on storage and
  provide retrieval filters that exclude rows from non-active models.
- Report (without failing) how many stored chunk rows belong to a different
  embedding model so operators and CODE-30 migrations can act on it.
"""

from __future__ import annotations

import logging
import math
import re
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Iterator, Mapping, Sequence

import backend.config as config

logger = logging.getLogger(__name__)

MAX_PGVECTOR_HNSW_DIMENSIONS = 2000
DEFAULT_CHUNK_TABLE = "CourseChunks"
DEFAULT_EMBEDDING_COLUMN = "embedding"
DEFAULT_MODEL_COLUMN = "embeddingModel"
DEFAULT_DIMENSIONS_COLUMN = "embeddingDimensions"

_IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_VECTOR_TYPE_RE = re.compile(
    r"^(?:[A-Za-z_][A-Za-z0-9_]*\.)?vector\((\d+)\)$",
    re.IGNORECASE,
)


class EmbeddingGuardError(Exception):
    """Base marker exception for embedding schema and vector guard errors."""


class EmbeddingSchemaMismatchError(EmbeddingGuardError, RuntimeError):
    """Raised when the database schema and embedding configuration conflict."""


class EmbeddingDimensionError(EmbeddingGuardError, ValueError):
    """Raised when an embedding vector has an unexpected length or value."""


@dataclass(frozen=True)
class MismatchedEmbeddingReport:
    """Content-free summary of chunk rows whose embedding model differs."""

    table_name: str
    configured_model: str
    mismatched_rows: int
    total_rows: int


@dataclass(frozen=True)
class SchemaGuardResult:
    """Result returned by startup schema validation."""

    table_name: str
    column_name: str
    configured_model: str
    configured_dimensions: int
    schema_dimensions: int
    mismatched_rows: int
    total_rows: int


def _validate_identifier(identifier: str, label: str) -> str:
    """Ensure a SQL table or column identifier contains only safe characters."""
    if not isinstance(identifier, str) or not _IDENTIFIER_RE.fullmatch(identifier):
        raise ValueError(f"Invalid SQL identifier for {label}.")
    return identifier


def _quote_identifier(identifier: str, label: str) -> str:
    """Validate and double-quote a PostgreSQL identifier."""
    return f'"{_validate_identifier(identifier, label)}"'


def _resolve_configured_dimensions(expected_dimensions: int | None) -> int:
    """Resolve and validate the target embedding dimension count."""
    dims = (
        config.RAG_EMBEDDING_DIMENSIONS
        if expected_dimensions is None
        else expected_dimensions
    )
    if isinstance(dims, bool) or not isinstance(dims, int) or dims <= 0:
        raise EmbeddingDimensionError(
            f"Invalid RAG_EMBEDDING_DIMENSIONS ({dims}): must be a positive integer."
        )
    if dims > MAX_PGVECTOR_HNSW_DIMENSIONS:
        raise EmbeddingDimensionError(
            f"Configured RAG_EMBEDDING_DIMENSIONS ({dims}) exceeds the pgvector "
            f"HNSW limit of {MAX_PGVECTOR_HNSW_DIMENSIONS}."
        )
    return dims


def _resolve_configured_model(configured_model: str | None) -> str:
    """Resolve and validate the non-empty active embedding model name."""
    raw = config.RAG_EMBEDDING_MODEL if configured_model is None else configured_model
    model = raw.strip() if isinstance(raw, str) else ""
    if not model:
        raise EmbeddingSchemaMismatchError(
            "RAG_EMBEDDING_MODEL must be configured and non-empty when RAG is enabled."
        )
    return model


@contextmanager
def _cursor_from(conn_or_cursor: Any) -> Iterator[Any]:
    """Yield a DB cursor from either a connection or an already-open cursor."""
    if hasattr(conn_or_cursor, "execute") and hasattr(conn_or_cursor, "fetchone"):
        yield conn_or_cursor
        return

    if not hasattr(conn_or_cursor, "cursor"):
        raise TypeError("Expected a database connection or cursor.")

    cursor = conn_or_cursor.cursor()
    if hasattr(cursor, "__enter__") and hasattr(cursor, "__exit__"):
        with cursor as managed_cursor:
            yield managed_cursor
        return

    try:
        yield cursor
    finally:
        if hasattr(cursor, "close"):
            cursor.close()


@contextmanager
def _open_connection(connection_provider: Callable[[], Any]) -> Iterator[Any]:
    """Obtain a connection from a callable returning a connection or context manager."""
    conn_or_cm = connection_provider()
    if conn_or_cm is None:
        raise EmbeddingSchemaMismatchError(
            "RAG_ENABLED is true, but no database connection is available to "
            "verify the chunk embedding schema."
        )
    if hasattr(conn_or_cm, "__enter__") and hasattr(conn_or_cm, "__exit__"):
        with conn_or_cm as conn:
            yield conn
        return
    yield conn_or_cm


def parse_vector_dimensions(
    type_name: str | None,
    *,
    table_name: str = DEFAULT_CHUNK_TABLE,
    column_name: str = DEFAULT_EMBEDDING_COLUMN,
) -> int:
    """Parse ``N`` from a PostgreSQL ``vector(N)`` type string."""
    normalized = (type_name or "").strip()
    match = _VECTOR_TYPE_RE.fullmatch(normalized)
    if not match:
        raise EmbeddingSchemaMismatchError(
            f"Column '{table_name}.{column_name}' has type '{normalized or 'unknown'}', "
            f"expected 'vector(N)' with N <= {MAX_PGVECTOR_HNSW_DIMENSIONS}."
        )
    dimensions = int(match.group(1))
    if dimensions <= 0:
        raise EmbeddingSchemaMismatchError(
            f"Column '{table_name}.{column_name}' has invalid vector dimension {dimensions}."
        )
    return dimensions


def read_embedding_column_dimension(
    conn_or_cursor: Any,
    *,
    table_name: str = DEFAULT_CHUNK_TABLE,
    column_name: str = DEFAULT_EMBEDDING_COLUMN,
) -> int:
    """Read the declared ``vector(N)`` dimension of the chunk embedding column."""
    _validate_identifier(table_name, "table_name")
    _validate_identifier(column_name, "column_name")

    query = """
        SELECT format_type(a.atttypid, a.atttypmod)
        FROM pg_catalog.pg_attribute a
        JOIN pg_catalog.pg_class c ON a.attrelid = c.oid
        JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = current_schema()
          AND LOWER(c.relname) = LOWER(%s)
          AND LOWER(a.attname) = LOWER(%s)
          AND a.attnum > 0
          AND NOT a.attisdropped
        ORDER BY (c.relname = %s) DESC, (a.attname = %s) DESC
        LIMIT 1
    """
    with _cursor_from(conn_or_cursor) as cursor:
        cursor.execute(query, (table_name, column_name, table_name, column_name))
        row = cursor.fetchone()

    if not row:
        raise EmbeddingSchemaMismatchError(
            f"Chunk embedding column '{table_name}.{column_name}' was not found in "
            "the database catalog. Run the CourseMaterials/CourseChunks migration "
            "before starting with RAG_ENABLED=true."
        )

    return parse_vector_dimensions(
        row[0],
        table_name=table_name,
        column_name=column_name,
    )


def count_mismatched_embedding_rows(
    conn_or_cursor: Any,
    *,
    configured_model: str | None = None,
    table_name: str = DEFAULT_CHUNK_TABLE,
    model_column: str = DEFAULT_MODEL_COLUMN,
) -> MismatchedEmbeddingReport:
    """Count stored chunk rows whose embedding model differs from configuration."""
    quoted_table = _quote_identifier(table_name, "table_name")
    quoted_model_col = _quote_identifier(model_column, "model_column")
    model = _resolve_configured_model(configured_model)

    query = (
        f"SELECT COUNT(*), "
        f"COALESCE(SUM(CASE WHEN {quoted_model_col} IS DISTINCT FROM %s "
        f"THEN 1 ELSE 0 END), 0) "
        f"FROM {quoted_table}"
    )
    with _cursor_from(conn_or_cursor) as cursor:
        cursor.execute(query, (model,))
        row = cursor.fetchone()

    total_rows = int(row[0]) if row and row[0] is not None else 0
    mismatched_rows = int(row[1]) if row and row[1] is not None else 0
    return MismatchedEmbeddingReport(
        table_name=table_name,
        configured_model=model,
        mismatched_rows=mismatched_rows,
        total_rows=total_rows,
    )


def report_mismatched_embedding_rows(
    conn_or_cursor: Any,
    *,
    configured_model: str | None = None,
    table_name: str = DEFAULT_CHUNK_TABLE,
    model_column: str = DEFAULT_MODEL_COLUMN,
) -> MismatchedEmbeddingReport:
    """Log and return the count of rows belonging to another embedding model."""
    report = count_mismatched_embedding_rows(
        conn_or_cursor,
        configured_model=configured_model,
        table_name=table_name,
        model_column=model_column,
    )
    if report.mismatched_rows > 0:
        logger.warning(
            "RAG embedding model check: %d of %d rows in %s belong to a different "
            "model than '%s'; retrieval excludes mismatched rows until re-embedded.",
            report.mismatched_rows,
            report.total_rows,
            report.table_name,
            report.configured_model,
        )
    else:
        logger.info(
            "RAG embedding model check: 0 mismatched rows out of %d rows in %s "
            "for model '%s'.",
            report.total_rows,
            report.table_name,
            report.configured_model,
        )
    return report


def validate_embedding_schema(
    conn_or_cursor: Any,
    *,
    configured_dimensions: int | None = None,
    configured_model: str | None = None,
    table_name: str = DEFAULT_CHUNK_TABLE,
    column_name: str = DEFAULT_EMBEDDING_COLUMN,
    model_column: str = DEFAULT_MODEL_COLUMN,
) -> SchemaGuardResult:
    """Validate database vector dimensions against configuration and report drift."""
    try:
        dims = _resolve_configured_dimensions(configured_dimensions)
    except EmbeddingDimensionError as exc:
        raise EmbeddingSchemaMismatchError(str(exc)) from exc

    model = _resolve_configured_model(configured_model)
    schema_dims = read_embedding_column_dimension(
        conn_or_cursor,
        table_name=table_name,
        column_name=column_name,
    )

    if schema_dims > MAX_PGVECTOR_HNSW_DIMENSIONS:
        raise EmbeddingSchemaMismatchError(
            f"Database column '{table_name}.{column_name}' is vector({schema_dims}), "
            f"which exceeds the pgvector HNSW limit of {MAX_PGVECTOR_HNSW_DIMENSIONS}."
        )

    if schema_dims != dims:
        raise EmbeddingSchemaMismatchError(
            f"Embedding dimension mismatch: RAG_EMBEDDING_DIMENSIONS is {dims} "
            f"(model '{model}'), but database column '{table_name}.{column_name}' "
            f"is vector({schema_dims}). Align RAG_EMBEDDING_DIMENSIONS with "
            f"{schema_dims} or run the schema migration before enabling RAG."
        )

    report = report_mismatched_embedding_rows(
        conn_or_cursor,
        configured_model=model,
        table_name=table_name,
        model_column=model_column,
    )
    return SchemaGuardResult(
        table_name=table_name,
        column_name=column_name,
        configured_model=model,
        configured_dimensions=dims,
        schema_dimensions=schema_dims,
        mismatched_rows=report.mismatched_rows,
        total_rows=report.total_rows,
    )


@contextmanager
def get_startup_db_connection() -> Iterator[Any]:
    """Open and close the shared PostgreSQL connection used for schema checks."""
    database_url = config.RAG_DATABASE_URL
    if not database_url:
        raise EmbeddingSchemaMismatchError(
            "RAG_ENABLED is true, but no database connection is configured. Set "
            "RAG_DATABASE_URL (or NEON_DATABASE_URL) to the PostgreSQL connection "
            "used by the backend."
        )

    try:
        import psycopg
    except ImportError:
        raise EmbeddingSchemaMismatchError(
            "RAG_ENABLED is true, but the PostgreSQL driver is unavailable. "
            "Install ai_service/backend/requirements.txt."
        ) from None

    connection = None
    try:
        connection = psycopg.connect(database_url)
        yield connection
    except EmbeddingSchemaMismatchError:
        raise
    except Exception:
        # Do not expose connection strings, provider details, or query contents.
        raise EmbeddingSchemaMismatchError(
            "RAG startup could not connect to the configured PostgreSQL database. "
            "Check RAG_DATABASE_URL/NEON_DATABASE_URL and database availability."
        ) from None
    finally:
        if connection is not None:
            connection.close()


def run_startup_schema_guard(
    *,
    connection_provider: Callable[[], Any] | None = None,
    table_name: str = DEFAULT_CHUNK_TABLE,
    column_name: str = DEFAULT_EMBEDDING_COLUMN,
    model_column: str = DEFAULT_MODEL_COLUMN,
) -> SchemaGuardResult | None:
    """Run startup schema validation when ``RAG_ENABLED`` is true."""
    if not config.RAG_ENABLED:
        return None

    try:
        _resolve_configured_dimensions(None)
    except EmbeddingDimensionError as exc:
        raise EmbeddingSchemaMismatchError(str(exc)) from exc
    _resolve_configured_model(None)

    provider = connection_provider or get_startup_db_connection
    with _open_connection(provider) as conn:
        return validate_embedding_schema(
            conn,
            table_name=table_name,
            column_name=column_name,
            model_column=model_column,
        )


def assert_embedding_dimension(
    vector: Sequence[float],
    expected_dimensions: int | None = None,
    *,
    context: str = "embedding",
) -> list[float]:
    """Validate that a single vector has the configured length and finite numbers."""
    expected = _resolve_configured_dimensions(expected_dimensions)
    if (
        vector is None
        or isinstance(vector, (str, bytes, bytearray, Mapping))
        or not isinstance(vector, Sequence)
    ):
        raise EmbeddingDimensionError(
            f"{context} must be a sequence of {expected} numeric values."
        )

    actual = len(vector)
    if actual != expected:
        raise EmbeddingDimensionError(
            f"{context} dimension mismatch: expected {expected} dimensions, got {actual}."
        )

    validated: list[float] = []
    for value in vector:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise EmbeddingDimensionError(
                f"{context} must contain only numeric values."
            )
        numeric = float(value)
        if not math.isfinite(numeric):
            raise EmbeddingDimensionError(
                f"{context} must contain only finite numeric values."
            )
        validated.append(numeric)
    return validated


def assert_embeddings_dimensions(
    vectors: Sequence[Sequence[float]],
    expected_dimensions: int | None = None,
    *,
    context: str = "document embedding",
) -> list[list[float]]:
    """Validate every vector in a batch before storage."""
    if (
        vectors is None
        or isinstance(vectors, (str, bytes, bytearray, Mapping))
        or not isinstance(vectors, Sequence)
    ):
        raise EmbeddingDimensionError(f"{context} batch must be a sequence of vectors.")
    return [
        assert_embedding_dimension(
            vec,
            expected_dimensions=expected_dimensions,
            context=f"{context}[{index}]",
        )
        for index, vec in enumerate(vectors)
    ]


def embed_documents_guarded(
    provider: Any,
    texts: Sequence[str],
    *,
    expected_dimensions: int | None = None,
) -> list[list[float]]:
    """Call ``provider.embed_documents`` and assert count and vector lengths."""
    items = list(texts)
    vectors = provider.embed_documents(items)
    if (
        vectors is None
        or isinstance(vectors, (str, bytes, bytearray, Mapping))
        or not isinstance(vectors, Sequence)
        or len(vectors) != len(items)
    ):
        raise EmbeddingDimensionError(
            f"Document embedding count mismatch: expected {len(items)} vectors."
        )
    return assert_embeddings_dimensions(
        vectors,
        expected_dimensions=expected_dimensions,
        context="document embedding",
    )


def embed_query_guarded(
    provider: Any,
    text: str,
    *,
    expected_dimensions: int | None = None,
) -> list[float]:
    """Call ``provider.embed_query`` and assert vector length before querying."""
    vector = provider.embed_query(text)
    return assert_embedding_dimension(
        vector,
        expected_dimensions=expected_dimensions,
        context="query embedding",
    )


def prepare_chunk_embedding_fields(
    vector: Sequence[float],
    *,
    model_name: str | None = None,
    expected_dimensions: int | None = None,
    embedding_field: str = DEFAULT_EMBEDDING_COLUMN,
    model_field: str = DEFAULT_MODEL_COLUMN,
    dimensions_field: str = DEFAULT_DIMENSIONS_COLUMN,
) -> dict[str, Any]:
    """Return validated embedding vector plus model and dimension metadata for storage."""
    validated = assert_embedding_dimension(
        vector,
        expected_dimensions=expected_dimensions,
        context="stored chunk embedding",
    )
    model = _resolve_configured_model(model_name)
    return {
        embedding_field: validated,
        model_field: model,
        dimensions_field: len(validated),
    }


def prepare_chunk_row_for_storage(
    row: Mapping[str, Any],
    *,
    model_name: str | None = None,
    expected_dimensions: int | None = None,
    embedding_field: str = DEFAULT_EMBEDDING_COLUMN,
    model_field: str = DEFAULT_MODEL_COLUMN,
    dimensions_field: str = DEFAULT_DIMENSIONS_COLUMN,
) -> dict[str, Any]:
    """Validate and populate embedding model and dimensions on a chunk row dict."""
    if embedding_field not in row:
        raise EmbeddingDimensionError(
            f"Chunk row is missing required '{embedding_field}' vector."
        )

    configured_model = _resolve_configured_model(model_name)
    existing_model = row.get(model_field)
    if existing_model is not None and str(existing_model).strip() != configured_model:
        raise EmbeddingSchemaMismatchError(
            f"Refusing to store chunk row for model '{existing_model}' while "
            f"configured model is '{configured_model}'."
        )

    fields = prepare_chunk_embedding_fields(
        row[embedding_field],
        model_name=configured_model,
        expected_dimensions=expected_dimensions,
        embedding_field=embedding_field,
        model_field=model_field,
        dimensions_field=dimensions_field,
    )

    existing_dims = row.get(dimensions_field)
    if existing_dims is not None and (
        isinstance(existing_dims, bool) or existing_dims != fields[dimensions_field]
    ):
        raise EmbeddingDimensionError(
            f"Chunk row '{dimensions_field}' ({existing_dims}) does not match "
            f"vector length ({fields[dimensions_field]})."
        )

    prepared = dict(row)
    prepared.update(fields)
    return prepared


def build_retrieval_model_filter(
    configured_model: str | None = None,
    *,
    table_alias: str | None = None,
    model_column: str = DEFAULT_MODEL_COLUMN,
) -> tuple[str, tuple[str, ...]]:
    """Build a parameterized SQL predicate excluding chunks from other models."""
    model = _resolve_configured_model(configured_model)
    quoted_col = _quote_identifier(model_column, "model_column")
    if table_alias is not None:
        quoted_alias = _quote_identifier(table_alias, "table_alias")
        column_ref = f"{quoted_alias}.{quoted_col}"
    else:
        column_ref = quoted_col
    return f"{column_ref} = %s", (model,)


def filter_rows_by_embedding_model(
    rows: Iterable[Mapping[str, Any]],
    configured_model: str | None = None,
    *,
    model_key: str = DEFAULT_MODEL_COLUMN,
) -> list[dict[str, Any]]:
    """Filter candidate chunk rows to only those matching the configured model."""
    model = _resolve_configured_model(configured_model)
    return [
        dict(row)
        for row in rows
        if isinstance(row.get(model_key), str) and row.get(model_key) == model
    ]

