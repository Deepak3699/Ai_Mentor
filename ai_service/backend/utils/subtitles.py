import math
import re
import subprocess
from typing import Any

# Default timeout in seconds for ffprobe calls so corrupted files cannot hang the pipeline
DEFAULT_PROBE_TIMEOUT = 10.0


class MediaProbeError(RuntimeError):
    """Raised when media probing (ffprobe) fails, times out, or produces invalid output."""

    pass


# Subclass TimeoutError so existing helpers like short_error() classify probe timeouts as "timeout"
class MediaProbeTimeoutError(MediaProbeError, TimeoutError):
    """Raised specifically when ffprobe execution times out."""

    pass


def run_ffprobe(
    cmd: list[str],
    timeout: float = DEFAULT_PROBE_TIMEOUT,
    subprocess_mod: Any = subprocess,
) -> subprocess.CompletedProcess:
    """Execute ffprobe with a finite timeout and sanitized internal error handling.

    Args:
        cmd: Full ffprobe command and arguments list.
        timeout: Maximum duration in seconds to wait for ffprobe (default: 10.0s).
        subprocess_mod: Subprocess module to use (allows dependency injection in tests).

    Returns:
        subprocess.CompletedProcess: Completed probe process result.

    Raises:
        MediaProbeTimeoutError: If ffprobe execution times out.
        MediaProbeError: If ffprobe is missing, fails, or exits with a non-zero code.
    """
    try:
        # Always enforce a finite timeout so ffprobe cannot block a worker thread forever
        return subprocess_mod.run(
            cmd,
            capture_output=True,
            text=True,
            check=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired as exc:
        # Raise controlled timeout error without echoing command args or file paths
        raise MediaProbeTimeoutError("Media probe timed out") from exc
    except FileNotFoundError as exc:
        # Raised when ffprobe binary is not installed or missing from PATH
        raise MediaProbeError("ffprobe executable not found") from exc
    except subprocess.CalledProcessError as exc:
        # Use a fixed message so raw stderr and local filesystem paths are never leaked
        raise MediaProbeError("ffprobe exited with non-zero status") from exc


def get_audio_duration(
    audio_path: str,
    timeout: float = DEFAULT_PROBE_TIMEOUT,
    subprocess_mod: Any = subprocess,
) -> float:
    """Return the duration of an audio file in seconds using ffprobe with a bounded timeout.

    Args:
        audio_path: Path to the audio file.
        timeout: Maximum duration in seconds to wait for ffprobe (default: 10.0s).
        subprocess_mod: Subprocess module to use (allows dependency injection in tests).

    Returns:
        float: Audio duration in seconds (strictly positive).

    Raises:
        MediaProbeTimeoutError: If ffprobe times out.
        MediaProbeError: If ffprobe fails, executable is missing, or duration is invalid/non-positive.
    """
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        audio_path,
    ]
    result = run_ffprobe(cmd, timeout=timeout, subprocess_mod=subprocess_mod)
    raw_output = result.stdout.strip() if result.stdout else ""
    try:
        duration = float(raw_output)
        # Reject non-finite, zero, or negative durations so bad probes are never treated as real audio
        if not math.isfinite(duration) or duration <= 0:
            raise ValueError("Duration must be finite and positive")
        return duration
    except (ValueError, TypeError) as exc:
        raise MediaProbeError("Invalid audio duration output from probe") from exc


def chunk_script(text: str, max_words: int = 12) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    chunks = []
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        words = sentence.split()
        for i in range(0, len(words), max_words):
            chunks.append(" ".join(words[i:i + max_words]))
    return chunks


def build_cues(script: str, duration: float) -> list[tuple[float, float, str]]:
    chunks = chunk_script(script)
    total_words = sum(len(c.split()) for c in chunks)
    if total_words == 0:
        return []
    cues, current = [], 0.0
    for index, chunk in enumerate(chunks):
        share = len(chunk.split()) / total_words * duration
        end = duration if index == len(chunks) - 1 else current + share
        cues.append((current, end, chunk))
        current = end
    return cues


def _fmt(seconds: float, sep: str) -> str:
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02}{sep}{ms:03}"


def write_subtitles(script: str, audio_path: str, out_base: str) -> tuple[str, str]:
    """Creates out_base.vtt and out_base.srt. Returns (vtt_path, srt_path)."""
    duration = get_audio_duration(audio_path)
    cues = build_cues(script, duration)

    vtt_path = out_base + ".vtt"
    srt_path = out_base + ".srt"

    with open(vtt_path, "w", encoding="utf-8") as f:
        f.write("WEBVTT\n\n")
        for start, end, text in cues:
            f.write(f"{_fmt(start, '.')} --> {_fmt(end, '.')}\n{text}\n\n")

    with open(srt_path, "w", encoding="utf-8") as f:
        for i, (start, end, text) in enumerate(cues, 1):
            f.write(f"{i}\n{_fmt(start, ',')} --> {_fmt(end, ',')}\n{text}\n\n")

    return vtt_path, srt_path
