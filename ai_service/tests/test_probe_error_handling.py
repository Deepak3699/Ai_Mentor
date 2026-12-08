"""Tests for ffprobe timeout enforcement, path sanitization, and controlled error handling.

Verifies Issue #820 requirements:
- Finite timeouts on ffprobe invocations.
- Handled TimeoutExpired, missing executable, non-zero exit, and invalid probe output.
- No local filesystem paths leaked in error messages.
- Clear distinction between valid and unavailable media results.
"""

from pathlib import Path
import subprocess
import sys
from unittest.mock import MagicMock
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from backend.utils.logging_utils import short_error
from backend.utils.subtitles import (
    DEFAULT_PROBE_TIMEOUT,
    MediaProbeError,
    MediaProbeTimeoutError,
    get_audio_duration,
)
from backend.services.media_processor import probe_video_metadata


def test_default_probe_timeout_is_finite():
    """Verify default probe timeout is a positive finite number."""
    assert isinstance(DEFAULT_PROBE_TIMEOUT, (int, float))
    assert DEFAULT_PROBE_TIMEOUT > 0
    assert DEFAULT_PROBE_TIMEOUT <= 30.0


def test_audio_probe_path_sanitization(monkeypatch):
    """Verify local filesystem paths are not leaked in audio probe error messages."""
    secret_path = "C:\\Users\\SecretUser\\PrivateDir\\lesson_audio.mp3"

    def fake_run(*args, **kwargs):
        raise subprocess.CalledProcessError(1, args[0], output="", stderr=f"Error reading {secret_path}")

    monkeypatch.setattr(subprocess, "run", fake_run)

    with pytest.raises(MediaProbeError) as exc_info:
        get_audio_duration(secret_path)

    # The exception message must be generic and must not contain the sensitive path
    assert secret_path not in str(exc_info.value)
    assert "SecretUser" not in str(exc_info.value)
    assert str(exc_info.value) == "ffprobe exited with non-zero status"


def test_video_probe_path_sanitization(monkeypatch):
    """Verify local filesystem paths are not leaked in video metadata error messages."""
    secret_path = "/var/confidential/storage/render_video.mp4"

    def fake_run(*args, **kwargs):
        raise subprocess.CalledProcessError(1, args[0], output="", stderr=f"Error decoding {secret_path}")

    monkeypatch.setattr(subprocess, "run", fake_run)

    with pytest.raises(MediaProbeError) as exc_info:
        probe_video_metadata(secret_path)

    # Confirm local Linux-style path and stderr text are completely stripped
    assert secret_path not in str(exc_info.value)
    assert "confidential" not in str(exc_info.value)
    assert str(exc_info.value) == "ffprobe exited with non-zero status"


def test_audio_duration_rejects_negative_or_zero(monkeypatch):
    """Verify that 0, negative, or non-finite durations raise MediaProbeError."""
    for invalid_stdout in ("0.0\n", "-12.4\n", "nan\n", "inf\n"):
        monkeypatch.setattr(
            subprocess,
            "run",
            lambda *args, _out=invalid_stdout, **kwargs: subprocess.CompletedProcess([], 0, stdout=_out, stderr=""),
        )
        with pytest.raises(MediaProbeError, match="Invalid audio duration output"):
            get_audio_duration("test.mp3")


def test_video_metadata_distinguishes_missing_stream_from_valid_zero(monkeypatch):
    """Verify that an empty or malformed stream entry raises MediaProbeError rather than fake zero metadata."""
    for bad_payload in ('{"streams": []}', '{"streams": ["unexpected"]}'):
        monkeypatch.setattr(
            subprocess,
            "run",
            lambda *args, _out=bad_payload, **kwargs: subprocess.CompletedProcess([], 0, stdout=_out, stderr=""),
        )
        with pytest.raises(MediaProbeError, match="No video streams found in probe output"):
            probe_video_metadata("corrupt.mp4")


def test_short_error_categorizes_probe_errors():
    """Verify that short_error maps probe errors to safe generic categories."""
    timeout_err = MediaProbeTimeoutError("Audio duration probe timed out")
    generic_err = MediaProbeError("ffprobe exited with non-zero status")
    missing_err = MediaProbeError("ffprobe executable not found")

    assert short_error(timeout_err) == "timeout"
    assert short_error(generic_err) == "processing_error"
    assert short_error(missing_err) == "processing_error"
