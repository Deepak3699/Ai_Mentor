
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

BACKEND_PATH = str(Path(__file__).resolve().parents[1])
if BACKEND_PATH not in sys.path:
    sys.path.insert(0, BACKEND_PATH)

from backend import db


def local_env(**overrides):
    env = {
        "DB_NAME": "test_db",
        "DB_USER": "test_user",
        "DB_PASSWORD": "test_password",
    }
    env.update(overrides)
    return env


def test_pool_settings_are_parsed():
    config = db.build_database_config(
        local_env(
            DB_POOL_MIN="1",
            DB_POOL_MAX="4",
            DB_POOL_ACQUIRE="15000",
            DB_POOL_IDLE="5000",
        )
    )

    assert config.min_size == 1
    assert config.max_size == 4
    assert config.acquire_timeout == 15
    assert config.max_idle == 5


def test_credentials_are_hidden_from_config_repr():
    config = db.build_database_config(local_env())

    assert "test_password" not in repr(config)
    assert "test_user" not in repr(config)


def test_invalid_pool_size_is_rejected():
    with pytest.raises(ValueError, match="pool size"):
        db.build_database_config(
            local_env(DB_POOL_MIN="5", DB_POOL_MAX="2")
        )


def test_invalid_pool_timeout_is_rejected():
    with pytest.raises(ValueError, match="pool timeout"):
        db.build_database_config(
            local_env(DB_POOL_ACQUIRE="0")
        )


def test_production_rejects_insecure_ssl():
    with pytest.raises(ValueError, match="insecure SSL"):
        db.build_database_config(
            local_env(
                NODE_ENV="production",
                ALLOW_INSECURE_DB_SSL="true",
            )
        )


def test_production_neon_requires_verify_full():
    with pytest.raises(ValueError, match="verify-full"):
        db.build_database_config(
            {
                "NODE_ENV": "production",
                "NEON_DATABASE_URL": (
                    "postgresql://test_user:test_password@localhost/test_db"
                    "?sslmode=require"
                ),
            }
        )


def test_production_neon_accepts_verify_full():
    config = db.build_database_config(
        {
            "NODE_ENV": "production",
            "NEON_DATABASE_URL": (
                "postgresql://test_user:test_password@localhost/test_db"
                "?sslmode=verify-full"
            ),
        }
    )

    assert "sslmode=verify-full" in config.conninfo
    assert "test_password" not in repr(config)


def test_neon_defaults_to_verified_tls():
    config = db.build_database_config(
        {
            "NEON_DATABASE_URL": (
                "postgresql://test_user:test_password@localhost/test_db"
            )
        }
    )

    assert "sslmode=verify-full" in config.conninfo


def test_insecure_ssl_is_allowed_only_outside_production():
    config = db.build_database_config(
        {
            "NEON_DATABASE_URL": (
                "postgresql://test_user:test_password@localhost/test_db"
                "?sslmode=require"
            ),
            "ALLOW_INSECURE_DB_SSL": "true",
        }
    )

    assert "sslmode=require" in config.conninfo


def test_missing_local_database_settings_are_rejected():
    with pytest.raises(ValueError, match="DB_NAME and DB_USER"):
        db.build_database_config({})


def test_connection_pool_initialization_and_health_check():
    mock_pool = MagicMock()
    mock_connection = MagicMock()
    mock_cursor = MagicMock()

    mock_pool.connection.return_value.__enter__.return_value = mock_connection
    mock_connection.cursor.return_value.__enter__.return_value = mock_cursor
    mock_cursor.fetchone.return_value = (1,)

    dummy_config = db.DatabaseConfig(conninfo="postgresql://localhost/test_db")

    with patch.object(db, "build_database_config", return_value=dummy_config):
        with patch.object(db, "ConnectionPool", return_value=mock_pool):
            with patch.object(db, "_pool", None):
                with patch.object(db, "_ca_temp_file", None):
                    db.open_database_pool()

    mock_pool.open.assert_called_once()
    mock_pool.connection.assert_called_once()
    mock_cursor.execute.assert_called_once_with("SELECT 1")


def test_connection_pool_startup_failure_is_sanitized():
    mock_pool = MagicMock()
    mock_pool.open.side_effect = Exception("secret connection details")

    dummy_config = db.DatabaseConfig(conninfo="postgresql://localhost/test_db")

    with patch.object(db, "build_database_config", return_value=dummy_config):
        with patch.object(db, "ConnectionPool", return_value=mock_pool):
            with patch.object(db, "_pool", None):
                with patch.object(db, "_ca_temp_file", None):
                    with pytest.raises(RuntimeError) as exc_info:
                        db.open_database_pool()

    assert "secret connection details" not in str(exc_info.value)
    mock_pool.close.assert_called_once()

def test_health_check_requires_initialized_pool():
    with patch.object(db, "_pool", None):
        with pytest.raises(RuntimeError, match="health check failed"):
            db.check_database_connection()


def test_close_database_pool_closes_pool():
    mock_pool = MagicMock()

    with patch.object(db, "_pool", mock_pool):
        with patch.object(db, "_ca_temp_file", None):
            db.close_database_pool()

    mock_pool.close.assert_called_once_with(timeout=5.0)


@pytest.mark.integration
def test_postgres_select_one_integration():
    database_url = os.getenv("TEST_DATABASE_URL")

    if not database_url:
        pytest.skip("TEST_DATABASE_URL is not configured.")

    config = db.DatabaseConfig(conninfo=database_url)

    from psycopg_pool import ConnectionPool

    pool = ConnectionPool(
        conninfo=config.conninfo,
        min_size=0,
        max_size=1,
        open=False,
    )

    try:
        pool.open(wait=True, timeout=10)
        with pool.connection() as connection:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                assert cursor.fetchone() == (1,)
    finally:
        pool.close()

def test_pool_constructor_failure_cleans_up_ca_file():
    dummy_config = db.DatabaseConfig(
        conninfo="postgresql://localhost/test_db",
        ca_temp_file="temporary-test-ca.crt",
    )

    with patch.object(db, "build_database_config", return_value=dummy_config):
        with patch.object(
            db,
            "ConnectionPool",
            side_effect=Exception("secret connection details"),
        ):
            with patch.object(db, "_pool", None):
                with patch.object(db, "_ca_temp_file", None):
                    with patch.object(db.os, "unlink") as mock_unlink:
                        with pytest.raises(RuntimeError) as exc_info:
                            db.open_database_pool()

    assert "secret connection details" not in str(exc_info.value)
    mock_unlink.assert_called_once_with("temporary-test-ca.crt")

def test_inline_ca_takes_precedence_over_ca_file(tmp_path):
    ca_file = tmp_path / "file-ca.crt"
    ca_file.write_text("file certificate", encoding="utf-8")

    config = db.build_database_config(
        {
            "NEON_DATABASE_URL": (
                "postgresql://test_user:test_password@localhost/test_db"
            ),
            "DB_SSL_CA": "inline certificate\\nsecond line",
            "DB_SSL_CA_FILE": str(ca_file),
        }
    )

    try:
        assert config.ca_temp_file is not None

        with open(config.ca_temp_file, encoding="utf-8") as cert_file:
            certificate = cert_file.read()

        assert certificate == "inline certificate\nsecond line"
    finally:
        if config.ca_temp_file:
            os.unlink(config.ca_temp_file)

def test_ca_file_is_used_when_inline_ca_is_missing(tmp_path):
    from urllib.parse import parse_qs, urlsplit

    ca_file = tmp_path / "root-ca.crt"
    ca_file.write_text("test certificate", encoding="utf-8")

    config = db.build_database_config(
        {
            "NEON_DATABASE_URL": (
                "postgresql://test_user:test_password@localhost/test_db"
            ),
            "DB_SSL_CA_FILE": str(ca_file),
        }
    )

    query = parse_qs(urlsplit(config.conninfo).query)

    assert config.ca_temp_file is None
    assert query["sslrootcert"] == [str(ca_file)]
    assert query["sslmode"] == ["verify-full"]


def test_duplicate_neon_ssl_modes_with_insecure_value_are_rejected():
    with pytest.raises(ValueError, match="verify-full"):
        db.build_database_config(
            {
                "NEON_DATABASE_URL": (
                    "postgresql://test_user:test_password@localhost/test_db"
                    "?sslmode=require&sslmode=disable"
                )
            }
        )
