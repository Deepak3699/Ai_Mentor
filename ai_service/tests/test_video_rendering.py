import json
import subprocess
import pytest
from unittest.mock import AsyncMock, MagicMock
import api


def test_fallback_command_creates_landscape_canvas_without_stretching():
    args = api.build_fallback_ffmpeg_args("portrait.mp4", "lesson.mp3", "lesson.mp4")
    graph = args[args.index("-filter_complex") + 1]
    assert "scale=1280:720:force_original_aspect_ratio=increase" in graph
    assert "crop=1280:720" in graph
    assert "gblur=sigma=28" in graph
    assert "scale=1280:720:force_original_aspect_ratio=decrease" in graph
    assert "overlay=(W-w)/2:(H-h)/2" in graph
    assert args[args.index("-c:v") + 1] == "libx264"
    assert "copy" not in args
    assert args[args.index("-movflags") + 1] == "+faststart"


# Verify default probe behavior and confirm the 10.0s timeout is passed through
def test_probe_video_metadata_returns_safe_normalized_values(monkeypatch):
    payload = {"streams": [{"width": 1280, "height": 720, "codec_name": "h264", "avg_frame_rate": "30/1", "bit_rate": "1500000"}]}
    mock_run = MagicMock(return_value=subprocess.CompletedProcess([], 0, stdout=json.dumps(payload), stderr=""))
    monkeypatch.setattr(subprocess, "run", mock_run)
    assert api.probe_video_metadata("video.mp4") == {"width": 1280, "height": 720, "codec": "h264", "frame_rate": "30/1", "bit_rate": 1500000}
    assert mock_run.call_args[1]["timeout"] == 10.0


# Hanging video probe should raise MediaProbeTimeoutError instead of blocking
def test_probe_video_metadata_timeout(monkeypatch):
    def fake_run(*args, **kwargs):
        raise subprocess.TimeoutExpired(cmd=args[0], timeout=10.0)

    monkeypatch.setattr(subprocess, "run", fake_run)
    with pytest.raises(api.MediaProbeTimeoutError, match="Media probe timed out"):
        api.probe_video_metadata("hang.mp4")


# Missing ffprobe binary should raise a controlled MediaProbeError
def test_probe_video_metadata_missing_executable(monkeypatch):
    def fake_run(*args, **kwargs):
        raise FileNotFoundError("ffprobe not found")

    monkeypatch.setattr(subprocess, "run", fake_run)
    with pytest.raises(api.MediaProbeError, match="ffprobe executable not found"):
        api.probe_video_metadata("video.mp4")


# Non-zero exit code should raise a sanitized MediaProbeError without leaking paths
def test_probe_video_metadata_non_zero_exit(monkeypatch):
    def fake_run(*args, **kwargs):
        raise subprocess.CalledProcessError(1, args[0])

    monkeypatch.setattr(subprocess, "run", fake_run)
    with pytest.raises(api.MediaProbeError, match="ffprobe exited with non-zero status"):
        api.probe_video_metadata("corrupt.mp4")


# Corrupted/non-JSON output from ffprobe should raise MediaProbeError
def test_probe_video_metadata_invalid_json(monkeypatch):
    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(args[0], 0, stdout="not valid json", stderr="")

    monkeypatch.setattr(subprocess, "run", fake_run)
    with pytest.raises(api.MediaProbeError, match="Invalid video metadata JSON"):
        api.probe_video_metadata("broken.mp4")


# Empty streams array should fail explicitly so callers know metadata is unavailable
def test_probe_video_metadata_empty_streams(monkeypatch):
    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(args[0], 0, stdout='{"streams": []}', stderr="")

    monkeypatch.setattr(subprocess, "run", fake_run)
    with pytest.raises(api.MediaProbeError, match="No video streams found"):
        api.probe_video_metadata("empty.mp4")


# Callers should be able to pass a custom timeout value
def test_probe_video_metadata_custom_timeout(monkeypatch):
    payload = {"streams": [{"width": 1920, "height": 1080, "codec_name": "h265", "avg_frame_rate": "60/1", "bit_rate": "3000000"}]}
    mock_run = MagicMock(return_value=subprocess.CompletedProcess([], 0, stdout=json.dumps(payload), stderr=""))
    monkeypatch.setattr(subprocess, "run", mock_run)
    meta = api.probe_video_metadata("video.mp4", timeout=4.0)
    assert meta["width"] == 1920
    assert mock_run.call_args[1]["timeout"] == 4.0

def test_avatar_normalization_preserves_audio_and_uses_landscape_filter():
    args = api.build_avatar_normalization_args("avatar-source.mp4", "lesson.mp4")
    graph = args[args.index("-filter_complex") + 1]
    assert "scale=1280:720:force_original_aspect_ratio=increase" in graph
    assert "scale=1280:720:force_original_aspect_ratio=decrease" in graph
    assert args[args.index("-map") + 1] == "[video]"
    assert "0:a?" in args
    assert "-stream_loop" not in args
    assert args[args.index("-c:v") + 1] == "libx264"
    assert args[args.index("-movflags") + 1] == "+faststart"

@pytest.mark.asyncio
async def test_run_ffmpeg_command_returns_success_with_empty_diagnostics(monkeypatch):
    process = MagicMock(returncode=0)
    process.communicate = AsyncMock(return_value=(b"", b""))
    create_process = AsyncMock(return_value=process)
    monkeypatch.setattr(api.asyncio, "create_subprocess_exec", create_process)

    returncode, error_message = await api.run_ffmpeg_command(["ffmpeg", "-version"])

    assert returncode == 0
    assert error_message == ""
    process.communicate.assert_awaited_once_with()


@pytest.mark.asyncio
async def test_run_ffmpeg_command_captures_nonzero_stderr(monkeypatch):
    process = MagicMock(returncode=1)
    process.communicate = AsyncMock(return_value=(b"ignored", b"render failed"))
    monkeypatch.setattr(
        api.asyncio,
        "create_subprocess_exec",
        AsyncMock(return_value=process),
    )

    returncode, error_message = await api.run_ffmpeg_command(["ffmpeg", "bad-input"])

    assert returncode == 1
    assert error_message == "render failed"


@pytest.mark.asyncio
async def test_run_ffmpeg_command_tolerates_missing_stderr(monkeypatch):
    process = MagicMock(returncode=1)
    process.communicate = AsyncMock(return_value=(b"", None))
    monkeypatch.setattr(
        api.asyncio,
        "create_subprocess_exec",
        AsyncMock(return_value=process),
    )

    returncode, error_message = await api.run_ffmpeg_command(["ffmpeg"])

    assert returncode == 1
    assert error_message == ""
