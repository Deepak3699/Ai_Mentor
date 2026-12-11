from fastapi import APIRouter, Path
from backend.services.job_tracker import get_job_status, get_transcript_content
from backend.services.media_processor import BASE_DIR
router = APIRouter()
@router.get("/status/{job_id}")
def get_status(
    job_id: str = Path(..., min_length=1, max_length=150, pattern=r"^[\w-]+$")
):
    return get_job_status(job_id)
@router.get("/transcript/{filename}")
def get_transcript(
    filename: str = Path(
        ...,
        min_length=6,
        max_length=200,
        pattern=r"^[\w-]+\.txt$",
    )
):
    return get_transcript_content(BASE_DIR, filename)
from __future__ import annotations
import threading
import datetime
import hashlib
import json
import os
import re
import uuid
from typing import Any
from cachetools import TTLCache
from backend.schemas.lessons import LessonRequest
# Shared state
active_jobs: set[str] = set()
job_lock = threading.Lock()
shutdown_failed_jobs: set[str] = set()
shutting_down: bool = False
# Cache configs: 1000 jobs, 1 hour TTL
job_status: TTLCache = TTLCache(maxsize=1000, ttl=3600)
generation_cache: TTLCache = TTLCache(maxsize=1000, ttl=3600)
def compute_cache_key(data: LessonRequest) -> str:
    """Compute a canonical SHA-256 hash for identical lesson generation parameters."""
    cache_data = json.dumps(
        {
            "course": data.course,
            "topic": data.topic,
            "celebrity": data.celebrity,
            "language": data.language,
            "voice_id": data.voice_id,
            "gender": data.gender,
            "speech_rate": data.speech_rate,
            "speech_pitch": data.speech_pitch,
            "preferences": (
                data.preferences.model_dump(exclude_none=True)
                if data.preferences
                else None
            ),
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(cache_data.encode("utf-8")).hexdigest()
def compute_base_filename(topic: str, force: bool = False) -> str:
    """Generate a clean, timestamped base filename for artifacts."""
    topic_clean = re.sub(r"[^\w\s-]", "", topic).strip().replace(" ", "_")
    topic_clean = topic_clean[:81]
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    unique_suffix = uuid.uuid4().hex[:8]
    return f"{topic_clean}_{timestamp}_{unique_suffix}"
def remove_failed_generation_cache(base_filename: str) -> None:
    """Remove cache entries that still point to this failed job."""
    for key, cached_filename in list(generation_cache.items()):
        if cached_filename == base_filename:
            generation_cache.pop(key, None)
def queue_job(base_filename: str, cache_key: str | None = None, force: bool = False) -> None:
    """Register a new job in the queue and active tracking set."""
    if not force and cache_key:
        generation_cache[cache_key] = base_filename
    job_status[base_filename] = {
        "status": "queued",
        "meta": {
            "timestamps": {
                "queued_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
            }
        },
    }
    active_jobs.add(base_filename)
def try_queue_job(
    base_filename: str,
    cache_key: str | None = None,
    force: bool = False,
    max_active_jobs: int = 2,
) -> bool:
    """Register a job only when active-job capacity is available."""
    with job_lock:
        if len(active_jobs) >= max_active_jobs:
            return False
        queue_job(base_filename, cache_key=cache_key, force=force)
        return True
def init_job_processing(base_filename: str) -> None:
    """Update job status to processing with a timestamp."""
    if base_filename not in job_status:
        job_status[base_filename] = {
            "status": "processing",
            "meta": {
                "timestamps": {
                    "started_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
                }
            },
        }
    else:
        job_status[base_filename]["status"] = "processing"
        if "meta" not in job_status[base_filename]:
            job_status[base_filename]["meta"] = {"timestamps": {}}
        if "timestamps" not in job_status[base_filename]["meta"]:
            job_status[base_filename]["meta"]["timestamps"] = {}
        job_status[base_filename]["meta"]["timestamps"]["started_at"] = (
            datetime.datetime.now(datetime.timezone.utc).isoformat()
        )
def mark_job_failed(
    base_filename: str,
    error: Exception | str | None = None,
    *,
    failure_code: str = "generation_failed",
) -> None:
    """Record a safe public failure state and always clear the generation cache."""
    public_messages = {
        "narration_failed": "Narration generation failed.",
        "source_video_missing": "Video rendering failed.",
        "ffmpeg_failed": "Video rendering failed.",
        "output_missing": "Video rendering failed.",
        "provider_failed": "AI provider generation failed.",
        "generation_failed": "Lesson generation failed.",
    }
    if failure_code not in public_messages:
        failure_code = "generation_failed"
    try:
        status = job_status.setdefault(base_filename, {})
        if base_filename not in shutdown_failed_jobs:
            message = public_messages[failure_code]
            status["status"] = "failed"
            status["error"] = message
            status["reason"] = message
            status["failure_code"] = failure_code
        meta = status.setdefault("meta", {})
        timestamps = meta.setdefault("timestamps", {})
        timestamps.setdefault(
            "failed_at",
            datetime.datetime.now(datetime.timezone.utc).isoformat(),
        )
    finally:
        remove_failed_generation_cache(base_filename)
def mark_job_ready(
    base_filename: str,
    cloudinary_url: str | None,
    local_video_url: str,
    subtitle_vtt_url: str | None,
    subtitle_srt_url: str | None,
    meta_info: dict[str, Any],
) -> None:
    """Mark a job as ready, store delivery URLs, and finalize metadata and completion timestamp."""
    if base_filename not in shutdown_failed_jobs:
        if base_filename in job_status:
            job_status[base_filename]["status"] = "ready"
            job_status[base_filename]["cloudinary_url"] = cloudinary_url
            job_status[base_filename]["local_video_url"] = local_video_url
            job_status[base_filename]["subtitle_url"] = subtitle_vtt_url
            job_status[base_filename]["subtitle_vtt_url"] = subtitle_vtt_url
            job_status[base_filename]["subtitle_srt_url"] = subtitle_srt_url
            meta = job_status[base_filename].setdefault("meta", {})
            timestamps = meta.setdefault("timestamps", {})
            for key, val in meta_info.items():
                meta[key] = val
            timestamps["completed_at"] = datetime.datetime.now(
                datetime.timezone.utc
            ).isoformat()
def get_job_status(job_id: str) -> dict[str, Any]:
    """Retrieve current job status object."""
    status_data = job_status.get(job_id, {"status": "not_found"})
    if isinstance(status_data, str):
        return {"status": status_data}
    return status_data
def get_transcript_content(base_dir: str, filename: str) -> dict[str, str]:
    """Read saved transcript content safely."""
    file_path = os.path.join(base_dir, "outputs", "text", filename)
    if os.path.exists(file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
        return {"content": content}
    return {"error": "Transcript not found"}
from __future__ import annotations
from typing import Any
from pydantic import BaseModel, Field
class JobStatusResponse(BaseModel):
    status: str
    filename: str | None = None
    text_file: str | None = None
    audio_file: str | None = None
    jobId: str | None = None
    cached: bool | None = None
    error: str | None = None
    reason: str | None = None
    cloudinary_url: str | None = None
    local_video_url: str | None = None
    subtitle_url: str | None = None
    subtitle_vtt_url: str | None = None
    subtitle_srt_url: str | None = None
    meta: dict[str, Any] | None = None
class GenerateLessonResponse(BaseModel):
    status: str
    filename: str
    text_file: str
    audio_file: str
    jobId: str
    cached: bool
class TranscriptResponse(BaseModel):
    content: str | None = None
    error: str | None = None
class JobTimestamps(BaseModel):
    queued_at: str | None = None
    started_at: str | None = None
    completed_at: str | None = None
    failed_at: str | None = None
class JobMetadata(BaseModel):
    timestamps: JobTimestamps = Field(default_factory=JobTimestamps)
    provider: str | None = None
    model: str | None = None
    duration_ms: int | None = None
    audio_seconds: float | None = None
    word_count: int | None = None
    renderer: str | None = None
    media: dict[str, Any] | None = None
ai_service/backend/api/v1/endpoints/assistant.py:1:from fastapi import APIRouter, Depends
ai_service/backend/api/v1/endpoints/assistant.py:7:router = APIRouter()
ai_service/backend/api/v1/endpoints/code.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/endpoints/code.py:5:router = APIRouter()
ai_service/backend/api/v1/endpoints/flashcards.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/endpoints/flashcards.py:5:router = APIRouter()
ai_service/backend/api/v1/endpoints/home.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/endpoints/home.py:3:router = APIRouter()
ai_service/backend/api/v1/endpoints/jobs.py:1:from fastapi import APIRouter, Path
ai_service/backend/api/v1/endpoints/jobs.py:5:router = APIRouter()
ai_service/backend/api/v1/endpoints/lessons.py:1:from fastapi import APIRouter, BackgroundTasks, HTTPException
ai_service/backend/api/v1/endpoints/lessons.py:13:router = APIRouter()
ai_service/backend/api/v1/endpoints/quiz.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/endpoints/quiz.py:5:router = APIRouter()
ai_service/backend/api/v1/endpoints/summary.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/endpoints/summary.py:6:router = APIRouter()
ai_service/backend/api/v1/endpoints/syllabus.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/endpoints/syllabus.py:5:router = APIRouter()
ai_service/backend/api/v1/endpoints/voices.py:2:from fastapi import APIRouter, Query
ai_service/backend/api/v1/endpoints/voices.py:5:router = APIRouter()
ai_service/backend/api/v1/router.py:1:from fastapi import APIRouter
ai_service/backend/api/v1/router.py:13:api_v1_router = APIRouter()
ai_service/backend/api/v1/router.py:15:api_v1_router.include_router(home_router)
ai_service/backend/api/v1/router.py:16:api_v1_router.include_router(voices_router)
ai_service/backend/api/v1/router.py:17:api_v1_router.include_router(syllabus_router)
ai_service/backend/api/v1/router.py:18:api_v1_router.include_router(quiz_router)
ai_service/backend/api/v1/router.py:19:api_v1_router.include_router(flashcards_router)
ai_service/backend/api/v1/router.py:20:api_v1_router.include_router(code_router)
ai_service/backend/api/v1/router.py:21:api_v1_router.include_router(lessons_router)
ai_service/backend/api/v1/router.py:22:api_v1_router.include_router(jobs_router)
ai_service/backend/api/v1/router.py:23:api_v1_router.include_router(assistant_router)
ai_service/backend/api/v1/router.py:24:api_v1_router.include_router(summary_router)
ai_service/backend/main.py:76:    app.include_router(api_v1_router)
docs/:
AI_LESSON_GENERATION_FLOW.md
ai-service
ENVIRONMENT.md
EXTERNAL_DEPENDENCY_MODEL.md
images
product-flow.md
docs/ai-service:
AI_LESSON_GENERATION_FLOW.md
AI_LESSON_VIDEO_ARCHITECTURE.md
docs/images:
learner-dashboard-dark.png
learner-dashboard-light.png
uptoskills-logo.png