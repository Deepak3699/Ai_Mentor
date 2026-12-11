
from __future__ import annotations

import os
import tempfile
import threading
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Iterator, Mapping
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from psycopg.conninfo import make_conninfo
from psycopg_pool import ConnectionPool


@dataclass
class DatabaseConfig:
    """Validated PostgreSQL connection and pool configuration."""

    conninfo: str = field(repr=False)
    min_size: int = 0
    max_size: int = 5
    acquire_timeout: float = 30.0
    max_idle: float = 10.0
    ca_temp_file: str | None = field(default=None, repr=False)


_pool: ConnectionPool | None = None
_pool_lock = threading.Lock()
_ca_temp_file: str | None = None


def _safe_int(env: Mapping[str, str], name: str, default: int) -> int:
    try:
        return int(env.get(name, str(default)).strip() or str(default))
    except (TypeError, ValueError):
        raise ValueError(
            f"Invalid database configuration: {name} must be an integer."
        ) from None


def _prepare_ca_file(
    env: Mapping[str, str],
) -> tuple[str | None, str | None]:
    """Return a readable CA path and an optional temporary file to clean up."""

    inline_ca = env.get("DB_SSL_CA", "").strip()

    if inline_ca:
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                suffix=".crt",
                delete=False,
            ) as cert_file:
                temp_path = cert_file.name
                cert_file.write(inline_ca.replace("\\n", "\n"))

            if os.name != "nt":
                os.chmod(temp_path, 0o600)

            return temp_path, temp_path
        except OSError:
            if temp_path:
                try:
                    os.unlink(temp_path)
                except OSError:
                    pass
            raise ValueError(
                "Invalid database TLS configuration: unable to prepare CA certificate."
            ) from None

    ca_file = env.get("DB_SSL_CA_FILE", "").strip()

    if ca_file:
        try:
            with open(ca_file, "r", encoding="utf-8") as cert_file:
                cert_file.read()
        except (OSError, UnicodeError):
            raise ValueError(
                "Invalid database TLS configuration: unable to read DB_SSL_CA_FILE."
            ) from None

        return ca_file, None

    return None, None


def build_database_config(
    environ: Mapping[str, str] | None = None,
) -> DatabaseConfig:
    """Build and validate PostgreSQL connection settings without connecting."""

    env = os.environ if environ is None else environ

    is_production = env.get("NODE_ENV", "").strip().lower() == "production"
    insecure_requested = (
        env.get("ALLOW_INSECURE_DB_SSL", "").strip().lower() == "true"
    )

    if is_production and insecure_requested:
        raise ValueError(
            "Invalid database TLS configuration: insecure SSL is forbidden in production."
        )

    min_size = _safe_int(env, "DB_POOL_MIN", 0)
    max_size = _safe_int(env, "DB_POOL_MAX", 5)
    acquire_ms = _safe_int(env, "DB_POOL_ACQUIRE", 30000)
    idle_ms = _safe_int(env, "DB_POOL_IDLE", 10000)

    if min_size < 0 or max_size < 1 or min_size > max_size:
        raise ValueError("Invalid database pool size configuration.")

    if acquire_ms <= 0 or idle_ms <= 0:
        raise ValueError("Invalid database pool timeout configuration.")

    ca_path, temp_ca_file = _prepare_ca_file(env)

    try:
        neon_url = env.get("NEON_DATABASE_URL", "").strip()

        if neon_url:
            try:
                parsed = urlsplit(neon_url)
                hostname = parsed.hostname
            except ValueError:
                raise ValueError(
                    "Invalid database configuration: NEON_DATABASE_URL is invalid."
                ) from None

            try:
                if parsed.scheme not in ("postgres", "postgresql") or not hostname:
                    raise ValueError(
                        "Invalid database configuration: NEON_DATABASE_URL is invalid."
                    )

                query_items = parse_qsl(
                    parsed.query,
                    keep_blank_values=True,
                )
                ssl_modes = [
                    value for key, value in query_items if key == "sslmode"
                ]
                ssl_mode = ssl_modes[0] if ssl_modes else None

                if is_production and ssl_mode != "verify-full":
                    raise ValueError(
                        "Invalid production database TLS configuration: "
                        "NEON_DATABASE_URL must use sslmode=verify-full."
                    )

                if (
                    not is_production
                    and not insecure_requested
                    and ssl_mode
                    and ssl_mode != "verify-full"
                ):
                    raise ValueError(
                        "Invalid database TLS configuration: "
                        "use sslmode=verify-full or explicitly allow insecure SSL in development."
                    )

                # Remove URL TLS options so they cannot override our settings.
                query_items = [
                    (key, value)
                    for key, value in query_items
                    if key not in {
                        "sslmode",
                        "sslrootcert",
                        "sslcert",
                        "sslkey",
                    }
                ]

                effective_ssl_mode = (
                    "require" if insecure_requested else "verify-full"
                )

                query_items.append(("sslmode", effective_ssl_mode))

                if ca_path:
                    query_items.append(("sslrootcert", ca_path))

                safe_url = urlunsplit(
                    (
                        parsed.scheme,
                        parsed.netloc,
                        parsed.path,
                        urlencode(query_items),
                        parsed.fragment,
                    )
                )

                conninfo = safe_url

            except ValueError:
                raise
            except Exception:
                raise ValueError(
                    "Invalid database configuration: NEON_DATABASE_URL is invalid."
                ) from None

        else:
            # Local PostgreSQL configuration.
            database = env.get("DB_NAME", "").strip()
            username = env.get("DB_USER", "").strip()
            password = env.get("DB_PASSWORD", "")
            host = env.get("DB_HOST", "").strip() or "localhost"
            port = _safe_int(env, "DB_PORT", 5432)

            if not database or not username:
                raise ValueError(
                    "Database configuration requires DB_NAME and DB_USER."
                )

            if not 1 <= port <= 65535:
                raise ValueError(
                    "Invalid database configuration: DB_PORT is out of range."
                )

            # Production connections must verify the server certificate.
            conninfo_options = {
                "host": host,
                "port": port,
                "dbname": database,
                "user": username,
                "password": password,
            }

            if is_production:
                conninfo_options["sslmode"] = "verify-full"
                if ca_path:
                    conninfo_options["sslrootcert"] = ca_path

            conninfo = make_conninfo(**conninfo_options)

        return DatabaseConfig(
            conninfo=conninfo,
            min_size=min_size,
            max_size=max_size,
            acquire_timeout=acquire_ms / 1000,
            max_idle=idle_ms / 1000,
            ca_temp_file=temp_ca_file,
        )

    except Exception:
        if temp_ca_file:
            try:
                os.unlink(temp_ca_file)
            except OSError:
                pass
        raise


def open_database_pool() -> None:
    """Create and open the PostgreSQL connection pool."""

    global _pool, _ca_temp_file

    with _pool_lock:
        if _pool is not None:
            return

        config = build_database_config()
        pool = None

        try:
            pool = ConnectionPool(
                conninfo=config.conninfo,
                min_size=config.min_size,
                max_size=config.max_size,
                timeout=config.acquire_timeout,
                max_idle=config.max_idle,
                open=False,
            )

            pool.open(wait=True, timeout=config.acquire_timeout)

            with pool.connection(timeout=config.acquire_timeout) as connection:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT 1")
                    if cursor.fetchone() != (1,):
                        raise RuntimeError("Database health check failed.")

            _pool = pool
            _ca_temp_file = config.ca_temp_file

        except Exception:
            if pool is not None:
                try:
                    pool.close()
                except Exception:
                    pass

            if config.ca_temp_file:
                try:
                    os.unlink(config.ca_temp_file)
                except OSError:
                    pass

            raise RuntimeError(
                "Database connection failed during startup. Check database configuration and availability."
            ) from None


@contextmanager
def get_db_connection() -> Iterator:
    """Borrow a connection from the pool and return it safely."""

    pool = _pool

    if pool is None:
        raise RuntimeError("Database connection pool is not initialized.")

    try:
        with pool.connection() as connection:
            yield connection
    except Exception:
        raise


def check_database_connection() -> bool:
    """Run a lightweight SELECT 1 database health check."""

    try:
        with get_db_connection() as connection:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                result = cursor.fetchone()

                if result != (1,):
                    raise RuntimeError("Unexpected database health-check result.")

        return True

    except Exception:
        raise RuntimeError("Database health check failed.") from None


def close_database_pool() -> None:
    """Close the connection pool and remove any temporary CA certificate."""

    global _pool, _ca_temp_file

    with _pool_lock:
        pool = _pool
        ca_file = _ca_temp_file
        _pool = None
        _ca_temp_file = None

    try:
        if pool is not None:
            pool.close(timeout=5.0)
    finally:
        if ca_file:
            try:
                os.unlink(ca_file)
            except OSError:
                pass
