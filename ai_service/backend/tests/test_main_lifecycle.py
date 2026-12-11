import asyncio
import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest

AI_SERVICE_PATH = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(AI_SERVICE_PATH))

from backend import main


def test_rag_disabled_starts_without_database():
    async def run_lifespan():
        with patch.object(main, "RAG_ENABLED", False):
            with patch.object(main, "validate_rag_service_key"):
                with patch.object(main, "check_ffmpeg"):
                    with patch.object(
                        main, "wait_for_jobs_to_finish", new_callable=AsyncMock
                    ) as mock_wait:
                        with patch.object(main.db, "open_database_pool") as mock_open:
                            with patch.object(
                                main.db, "close_database_pool"
                            ) as mock_close:
                                async with main.lifespan(main.app):
                                    pass

        mock_open.assert_not_called()
        mock_close.assert_not_called()
        mock_wait.assert_awaited_once()

    asyncio.run(run_lifespan())

def test_rag_enabled_opens_and_closes_database_in_order():
    async def run_lifespan():
        events = []

        async def mock_wait(**kwargs):
            events.append("wait")

        with patch.object(main, "RAG_ENABLED", True):
            with patch.object(main, "validate_rag_service_key"):
                with patch.object(main, "check_ffmpeg"):
                    with patch.object(
                        main, "wait_for_jobs_to_finish", side_effect=mock_wait
                    ) as mock_wait:
                        with patch.object(
                            main.db,
                            "open_database_pool",
                            side_effect=lambda: events.append("open"),
                        ):
                            with patch.object(
                                main.db,
                                "close_database_pool",
                                side_effect=lambda: events.append("close"),
                            ):
                                async with main.lifespan(main.app):
                                    events.append("running")

        assert events == ["open", "running", "wait", "close"]
        assert mock_wait.await_args.kwargs["timeout_seconds"] == 30

    asyncio.run(run_lifespan())

def test_database_closes_even_if_shutdown_wait_fails():
    async def run_lifespan():
        events = []

        async def failing_wait(**kwargs):
            events.append("wait")
            raise RuntimeError("Simulated shutdown failure")

        with patch.object(main, "RAG_ENABLED", True):
            with patch.object(main, "validate_rag_service_key"):
                with patch.object(main, "check_ffmpeg"):
                    with patch.object(
                        main, "wait_for_jobs_to_finish", side_effect=failing_wait
                    ):
                        with patch.object(
                            main.db,
                            "open_database_pool",
                            side_effect=lambda: events.append("open"),
                        ):
                            with patch.object(
                                main.db,
                                "close_database_pool",
                                side_effect=lambda: events.append("close"),
                            ):
                                with pytest.raises(
                                    RuntimeError, match="Simulated shutdown failure"
                                ):
                                    async with main.lifespan(main.app):
                                        events.append("running")

        assert events == ["open", "running", "wait", "close"]

    asyncio.run(run_lifespan())

def test_rag_enabled_database_startup_failure_prevents_application_start():
    async def run_lifespan():
        with patch.object(main, "RAG_ENABLED", True):
            with patch.object(main, "validate_rag_service_key"):
                with patch.object(main, "check_ffmpeg"):
                    with patch.object(
                        main.db,
                        "open_database_pool",
                        side_effect=RuntimeError("Database startup failed"),
                    ) as mock_open:
                        with patch.object(
                            main.db, "close_database_pool"
                        ) as mock_close:
                            with pytest.raises(
                                RuntimeError, match="Database startup failed"
                            ):
                                async with main.lifespan(main.app):
                                    pytest.fail(
                                        "Application started despite database failure."
                                    )

        mock_open.assert_called_once()
        mock_close.assert_not_called()

    asyncio.run(run_lifespan())
