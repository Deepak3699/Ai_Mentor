"""Embedding provider interface and its Gemini implementation.

Design notes
------------
* ``EmbeddingProvider`` is deliberately separate from the chat provider
  abstraction: an embedding-only provider must not implement chat methods.
* There is intentionally NO fallback embedding provider. Vectors produced by
  different models are not comparable, so mixing them would corrupt search.
* Retries use exponential backoff inside a bounded time window derived from
  ``LLM_TIMEOUT_SECONDS``. Authentication and invalid-input failures are never
  retried.
* L2 normalization: vectors are normalized to unit length by default
  (``normalize=True``). Cosine distance does not require it, but Gemini does
  not return unit vectors when ``output_dimensionality`` is reduced, and unit
  vectors keep cosine, dot-product and L2 distance consistent. Recorded here so
  the choice is explicit.
* Input text and vectors are never logged and never placed in exceptions.
"""

from __future__ import annotations

import math
import time
from abc import ABC, abstractmethod
from typing import Any, Callable, Sequence

import httpx
from google.genai import types

from backend.config import (
    LLM_TIMEOUT_SECONDS,
    RAG_EMBEDDING_BATCH_SIZE,
    RAG_EMBEDDING_DIMENSIONS,
    RAG_EMBEDDING_MODEL,
)
from backend.services.providers.gemini_provider import get_gemini_client
from backend.utils.logging_utils import log_event

TASK_TYPE_DOCUMENT = "RETRIEVAL_DOCUMENT"
TASK_TYPE_QUERY = "RETRIEVAL_QUERY"

BACKOFF_BASE_SECONDS = 1.0
BACKOFF_MAX_SECONDS = 8.0


# --------------------------------------------------------------------------
# Typed errors. Messages are fixed strings: they never contain provider text,
# credentials, input text or vectors.
# --------------------------------------------------------------------------
class EmbeddingError(Exception):
    """Base class for all embedding failures."""

    code = "EMBEDDING_ERROR"
    retryable = False
    message = "Embedding generation failed"

    def __init__(self) -> None:
        super().__init__(self.message)


class EmbeddingRateLimitedError(EmbeddingError):
    code = "EMBEDDING_RATE_LIMITED"
    retryable = True
    message = "Embedding provider rate limit reached"


class EmbeddingConfigurationError(EmbeddingError):
    """Missing client/credentials or rejected authentication."""

    code = "EMBEDDING_CONFIGURATION"
    message = "Embedding provider is not configured correctly"


class EmbeddingTimeoutError(EmbeddingError):
    code = "EMBEDDING_TIMEOUT"
    retryable = True
    message = "Embedding provider timed out"


class EmbeddingUnavailableError(EmbeddingError):
    code = "EMBEDDING_UNAVAILABLE"
    retryable = True
    message = "Embedding provider is temporarily unavailable"


class EmbeddingInvalidInputError(EmbeddingError):
    code = "EMBEDDING_INVALID_INPUT"
    message = "Embedding input was rejected"


class EmbeddingInvalidResponseError(EmbeddingError):
    code = "EMBEDDING_INVALID_RESPONSE"
    message = "Embedding provider returned an invalid response"


# --------------------------------------------------------------------------
# Interface
# --------------------------------------------------------------------------
class EmbeddingProvider(ABC):
    """Turns text into fixed-dimension vectors."""

    @property
    @abstractmethod
    def provider_name(self) -> str: ...

    @property
    @abstractmethod
    def model_name(self) -> str: ...

    @property
    @abstractmethod
    def dimensions(self) -> int: ...

    @abstractmethod
    def embed_documents(self, texts: Sequence[str]) -> list[list[float]]:
        """Embed many texts. Output order matches input order."""

    @abstractmethod
    def embed_query(self, text: str) -> list[float]:
        """Embed one search query."""


def l2_normalize(vector: list[float]) -> list[float]:
    """Scale a vector to unit length."""
    norm = math.sqrt(sum(value * value for value in vector))
    if norm == 0 or not math.isfinite(norm):
        raise EmbeddingInvalidResponseError()
    return [value / norm for value in vector]


def _classify_error(error: Exception) -> EmbeddingError:
    """Map any failure to a typed error without keeping provider text."""
    if isinstance(error, EmbeddingError):
        return error
    if isinstance(error, (TimeoutError, httpx.TimeoutException)):
        return EmbeddingTimeoutError()

    status = getattr(error, "code", None)
    if isinstance(status, int):
        if status == 429:
            return EmbeddingRateLimitedError()
        if status in (401, 403):
            return EmbeddingConfigurationError()
        if status in (408, 504):
            return EmbeddingTimeoutError()
        if status >= 500:
            return EmbeddingUnavailableError()
        if 400 <= status < 500:
            return EmbeddingInvalidInputError()

    return EmbeddingUnavailableError()


# --------------------------------------------------------------------------
# Gemini implementation
# --------------------------------------------------------------------------
class GeminiEmbeddingProvider(EmbeddingProvider):
    """Gemini embeddings with batching, bounded retries and typed errors."""

    def __init__(
        self,
        *,
        client_getter: Callable[[], Any] = get_gemini_client,
        model: str | None = None,
        dimensions: int | None = None,
        batch_size: int | None = None,
        max_retry_seconds: float | None = None,
        normalize: bool = True,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._client_getter = client_getter
        self._model = model or RAG_EMBEDDING_MODEL
        self._dimensions = dimensions if dimensions is not None else RAG_EMBEDDING_DIMENSIONS
        self._batch_size = batch_size if batch_size is not None else RAG_EMBEDDING_BATCH_SIZE
        self._max_retry_seconds = (
            max_retry_seconds if max_retry_seconds is not None else LLM_TIMEOUT_SECONDS
        )
        self._normalize = normalize
        self._sleep = sleep
        self._clock = clock

        if self._dimensions <= 0:
            raise ValueError("dimensions must be greater than 0")
        if self._batch_size <= 0:
            raise ValueError("batch_size must be greater than 0")

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return self._model

    @property
    def dimensions(self) -> int:
        return self._dimensions

    def embed_documents(self, texts: Sequence[str]) -> list[list[float]]:
        items = list(texts)
        if not items:
            return []
        self._validate_texts(items)

        vectors: list[list[float]] = []
        for start in range(0, len(items), self._batch_size):
            batch = items[start : start + self._batch_size]
            vectors.extend(self._embed_batch(batch, TASK_TYPE_DOCUMENT))
        return vectors

    def embed_query(self, text: str) -> list[float]:
        self._validate_texts([text])
        return self._embed_batch([text], TASK_TYPE_QUERY)[0]

    @staticmethod
    def _validate_texts(texts: list[Any]) -> None:
        for text in texts:
            if not isinstance(text, str) or not text.strip():
                raise EmbeddingInvalidInputError()

    def _embed_batch(self, batch: list[str], task_type: str) -> list[list[float]]:
        client = self._client_getter()
        if client is None:
            raise EmbeddingConfigurationError()

        deadline = self._clock() + self._max_retry_seconds
        attempt = 0

        while True:
            remaining = max(deadline - self._clock(), 1.0)
            try:
                response = client.models.embed_content(
                    model=self._model,
                    contents=batch,
                    config=types.EmbedContentConfig(
                        task_type=task_type,
                        output_dimensionality=self._dimensions,
                        http_options=types.HttpOptions(timeout=int(remaining * 1000)),
                    ),
                )
                return self._parse_response(response, len(batch))
            except Exception as error:  # noqa: BLE001 - mapped to typed errors
                failure = _classify_error(error)
                if not failure.retryable:
                    raise failure from None

                delay = min(BACKOFF_BASE_SECONDS * (2**attempt), BACKOFF_MAX_SECONDS)
                if self._clock() + delay >= deadline:
                    raise failure from None

                log_event(
                    "WARN",
                    "Embedding request failed; retrying",
                    category=failure.code,
                    attempt=attempt + 1,
                )
                self._sleep(delay)
                attempt += 1

    def _parse_response(self, response: Any, expected_count: int) -> list[list[float]]:
        embeddings = getattr(response, "embeddings", None)
        if not isinstance(embeddings, (list, tuple)) or len(embeddings) != expected_count:
            raise EmbeddingInvalidResponseError()

        vectors: list[list[float]] = []
        for item in embeddings:
            values = getattr(item, "values", None)
            if not isinstance(values, (list, tuple)) or len(values) != self._dimensions:
                raise EmbeddingInvalidResponseError()
            try:
                vector = [float(value) for value in values]
            except (TypeError, ValueError):
                raise EmbeddingInvalidResponseError() from None
            if not all(math.isfinite(value) for value in vector):
                raise EmbeddingInvalidResponseError()
            vectors.append(l2_normalize(vector) if self._normalize else vector)
        return vectors