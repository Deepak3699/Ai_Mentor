from __future__ import annotations

import math

import pytest

from backend.services.providers.embedding_provider import (
    TASK_TYPE_DOCUMENT,
    TASK_TYPE_QUERY,
    EmbeddingConfigurationError,
    EmbeddingInvalidInputError,
    EmbeddingInvalidResponseError,
    EmbeddingRateLimitedError,
    EmbeddingTimeoutError,
    EmbeddingUnavailableError,
    GeminiEmbeddingProvider,
)

DIMS = 3
SECRET = "SECRET-STUDENT-TEXT"


class FakeAPIError(Exception):
    def __init__(self, code: int, message: str = "provider failure") -> None:
        super().__init__(message)
        self.code = code


class FakeEmbedding:
    def __init__(self, values):
        self.values = values


class FakeResponse:
    def __init__(self, embeddings):
        self.embeddings = embeddings


class FakeModels:
    def __init__(self, handler):
        self._handler = handler
        self.calls = []

    def embed_content(self, *, model, contents, config):
        self.calls.append({"model": model, "contents": list(contents), "config": config})
        return self._handler(list(contents), len(self.calls))


class FakeClient:
    def __init__(self, handler):
        self.models = FakeModels(handler)


class FakeClock:
    def __init__(self):
        self.now = 0.0
        self.delays = []

    def clock(self):
        return self.now

    def sleep(self, seconds):
        self.delays.append(seconds)
        self.now += seconds


def index_vector(text):
    """Vector that encodes the text's number, so order can be checked."""
    return FakeEmbedding([float(text[1:]), 0.0, 1.0])


def ok_handler(contents, _call_number):
    return FakeResponse([index_vector(text) for text in contents])


def make_provider(client, clock=None, **overrides):
    clock = clock or FakeClock()
    options = {
        "client_getter": lambda: client,
        "model": "test-embedding-model",
        "dimensions": DIMS,
        "batch_size": 2,
        "max_retry_seconds": 30,
        "normalize": False,
        "sleep": clock.sleep,
        "clock": clock.clock,
    }
    options.update(overrides)
    return GeminiEmbeddingProvider(**options), clock


def test_batching_splits_inputs_and_preserves_order():
    client = FakeClient(ok_handler)
    provider, _ = make_provider(client)

    vectors = provider.embed_documents(["t0", "t1", "t2", "t3", "t4"])

    assert [len(call["contents"]) for call in client.models.calls] == [2, 2, 1]
    assert [vector[0] for vector in vectors] == [0.0, 1.0, 2.0, 3.0, 4.0]


def test_requests_use_document_and_query_task_types_and_dimensions():
    client = FakeClient(ok_handler)
    provider, _ = make_provider(client)

    provider.embed_documents(["t1"])
    provider.embed_query("t2")

    document_config = client.models.calls[0]["config"]
    query_config = client.models.calls[1]["config"]
    assert document_config.task_type == TASK_TYPE_DOCUMENT
    assert query_config.task_type == TASK_TYPE_QUERY
    assert document_config.output_dimensionality == DIMS
    assert client.models.calls[0]["model"] == "test-embedding-model"


def test_vectors_are_l2_normalized_when_enabled():
    client = FakeClient(lambda contents, _n: FakeResponse([FakeEmbedding([3.0, 4.0, 0.0])]))
    provider, _ = make_provider(client, normalize=True)

    vector = provider.embed_query("t1")

    assert vector == pytest.approx([0.6, 0.8, 0.0])
    assert math.sqrt(sum(value * value for value in vector)) == pytest.approx(1.0)


def test_zero_vector_cannot_be_normalized():
    client = FakeClient(lambda contents, _n: FakeResponse([FakeEmbedding([0.0, 0.0, 0.0])]))
    provider, _ = make_provider(client, normalize=True)

    with pytest.raises(EmbeddingInvalidResponseError):
        provider.embed_query("t1")


def test_empty_input_returns_empty_result_without_api_call():
    client = FakeClient(ok_handler)
    provider, _ = make_provider(client)

    assert provider.embed_documents([]) == []
    assert client.models.calls == []


@pytest.mark.parametrize("bad_query", ["", "   ", None, 5])
def test_blank_or_non_string_query_is_rejected_without_api_call(bad_query):
    client = FakeClient(ok_handler)
    provider, _ = make_provider(client)

    with pytest.raises(EmbeddingInvalidInputError):
        provider.embed_query(bad_query)
    assert client.models.calls == []


def test_blank_document_is_rejected_without_api_call():
    client = FakeClient(ok_handler)
    provider, _ = make_provider(client)

    with pytest.raises(EmbeddingInvalidInputError):
        provider.embed_documents(["t1", "  "])
    assert client.models.calls == []


def test_retries_rate_limits_with_exponential_backoff_then_succeeds():
    def handler(contents, call_number):
        if call_number <= 2:
            raise FakeAPIError(429)
        return ok_handler(contents, call_number)

    client = FakeClient(handler)
    provider, clock = make_provider(client)

    vectors = provider.embed_documents(["t7"])

    assert vectors[0][0] == 7.0
    assert len(client.models.calls) == 3
    assert clock.delays == [1.0, 2.0]


def test_retries_stop_after_bounded_time_with_typed_error():
    def handler(_contents, _call_number):
        raise FakeAPIError(503)

    client = FakeClient(handler)
    provider, clock = make_provider(client, max_retry_seconds=5)

    with pytest.raises(EmbeddingUnavailableError):
        provider.embed_documents(["t1"])

    assert len(client.models.calls) == 3
    assert sum(clock.delays) < 5


def test_persistent_rate_limit_ends_with_rate_limited_error():
    client = FakeClient(lambda _c, _n: (_ for _ in ()).throw(FakeAPIError(429)))
    provider, _ = make_provider(client, max_retry_seconds=3)

    with pytest.raises(EmbeddingRateLimitedError):
        provider.embed_query("t1")


def test_timeouts_are_retried_then_reported_as_timeout_error():
    def handler(_contents, _call_number):
        raise TimeoutError("slow")

    client = FakeClient(handler)
    provider, _ = make_provider(client, max_retry_seconds=4)

    with pytest.raises(EmbeddingTimeoutError):
        provider.embed_query("t1")
    assert len(client.models.calls) > 1


@pytest.mark.parametrize("status", [401, 403])
def test_authentication_errors_are_not_retried(status):
    client = FakeClient(lambda _c, _n: (_ for _ in ()).throw(FakeAPIError(status)))
    provider, clock = make_provider(client)

    with pytest.raises(EmbeddingConfigurationError):
        provider.embed_query("t1")

    assert len(client.models.calls) == 1
    assert clock.delays == []


def test_invalid_input_errors_are_not_retried():
    client = FakeClient(lambda _c, _n: (_ for _ in ()).throw(FakeAPIError(400)))
    provider, clock = make_provider(client)

    with pytest.raises(EmbeddingInvalidInputError):
        provider.embed_query("t1")

    assert len(client.models.calls) == 1
    assert clock.delays == []


def test_missing_client_raises_configuration_error():
    provider, _ = make_provider(None)

    with pytest.raises(EmbeddingConfigurationError):
        provider.embed_query("t1")


def test_wrong_vector_count_raises_typed_error_without_retry():
    client = FakeClient(lambda _c, _n: FakeResponse([FakeEmbedding([1.0, 0.0, 0.0])]))
    provider, _ = make_provider(client)

    with pytest.raises(EmbeddingInvalidResponseError):
        provider.embed_documents(["t1", "t2"])
    assert len(client.models.calls) == 1


def test_wrong_vector_length_raises_typed_error():
    client = FakeClient(lambda _c, _n: FakeResponse([FakeEmbedding([1.0, 0.0])]))
    provider, _ = make_provider(client)

    with pytest.raises(EmbeddingInvalidResponseError):
        provider.embed_query("t1")


def test_missing_embeddings_field_raises_typed_error():
    client = FakeClient(lambda _c, _n: object())
    provider, _ = make_provider(client)

    with pytest.raises(EmbeddingInvalidResponseError):
        provider.embed_query("t1")


def test_errors_and_logs_never_contain_input_text(capsys, caplog):
    def handler(_contents, _call_number):
        raise FakeAPIError(500, f"provider echoed {SECRET}")

    client = FakeClient(handler)
    provider, _ = make_provider(client, max_retry_seconds=3)

    with pytest.raises(EmbeddingUnavailableError) as excinfo:
        provider.embed_documents([f"t1 {SECRET}"])

    error = excinfo.value
    assert SECRET not in str(error)
    assert SECRET not in repr(error)
    assert error.__cause__ is None
    assert error.__suppress_context__ is True

    captured = capsys.readouterr()
    assert SECRET not in captured.out
    assert SECRET not in captured.err
    assert SECRET not in caplog.text