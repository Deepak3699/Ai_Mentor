
import os
from urllib.parse import urlsplit

from dotenv import load_dotenv

if not os.getenv("PYTEST_CURRENT_TEST"):
    load_dotenv(override=False)

# Required: Primary AI provider
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

# LLM call timeout in seconds
LLM_TIMEOUT_SECONDS = int(os.getenv("LLM_TIMEOUT_SECONDS", "60") or "60")

# Optional: Fallback AI provider
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

# Optional: Cloudinary storage
CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME")
CLOUDINARY_API_KEY = os.getenv("CLOUDINARY_API_KEY")
CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET")

# D-ID AI Avatar
DID_API_KEY = os.getenv("DID_API_KEY")
DID_API_URL = os.getenv("DID_API_URL", "https://api.d-id.com")
DID_SOURCE_URL = os.getenv("DID_SOURCE_URL")

GROQ_ENABLED = bool(GROQ_API_KEY)

CLOUDINARY_ENABLED = all([
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,
])

# Application environment and CORS configuration
APP_ENV = os.getenv("APP_ENV", "development").strip().lower()


def parse_allowed_origins(raw_origins, app_env):
    """Parse and validate a comma-separated list of HTTP(S) origins."""
    environment = app_env.strip().lower()

    if environment not in ("development", "production"):
        raise ValueError(
            "APP_ENV must be either 'development' or 'production'."
        )

    if not raw_origins or not raw_origins.strip():
        if environment == "production":
            raise ValueError(
                "ALLOWED_ORIGINS must be explicitly configured in production."
            )

        return [
            "http://localhost:5173",
            "http://localhost:5174",
        ]

    origins = []

    for item in raw_origins.split(","):
        origin = item.strip()

        if not origin or origin == "*":
            raise ValueError(f"Invalid CORS origin: {origin!r}")

        try:
            parsed = urlsplit(origin)
            hostname = parsed.hostname
            port = parsed.port
        except ValueError as exc:
            raise ValueError(f"Invalid CORS origin: {origin!r}") from exc

        if (
            parsed.scheme.lower() not in ("http", "https")
            or not parsed.netloc
            or not hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in ("", "/")
            or parsed.query
            or parsed.fragment
            or any(char.isspace() for char in origin)
        ):
            raise ValueError(f"Invalid CORS origin: {origin!r}")

        hostname = hostname.lower().rstrip(".")

        if not hostname:
            raise ValueError(f"Invalid CORS origin: {origin!r}")

        # Reconstruct the hostname correctly, including IPv6 addresses.
        if ":" in hostname:
            hostname = f"[{hostname}]"

        normalized = f"{parsed.scheme.lower()}://{hostname}"

        if port is not None:
            normalized += f":{port}"

        if normalized not in origins:
            origins.append(normalized)

    return origins


ALLOWED_ORIGINS = parse_allowed_origins(
    os.getenv("ALLOWED_ORIGINS"),
    APP_ENV,
)


def validate_config():
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY is required for the AI service.")
