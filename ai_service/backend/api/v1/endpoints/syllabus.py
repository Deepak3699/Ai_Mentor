import json
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from backend.schemas.lessons import SyllabusRequest
from backend.services.providers import manager as provider_manager

router = APIRouter()
SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def _syllabus_sse_generator(data: SyllabusRequest):
    try:
        for event in provider_manager.stream_syllabus(data):
            yield f"data: {json.dumps(event)}\n\n"
    except Exception:
        err = {"type": "error", "message": "Failed to generate syllabus"}
        yield f"data: {json.dumps(err)}\n\n"


@router.post("/generate-syllabus/stream")
def generate_syllabus_stream(data: SyllabusRequest):
    return StreamingResponse(
        _syllabus_sse_generator(data),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.post("/generate-syllabus")
def generate_syllabus(data: SyllabusRequest, request: Request | None = None):
    accept = request.headers.get("accept", "") if request is not None else ""
    if "text/event-stream" in accept.lower():
        return StreamingResponse(
            _syllabus_sse_generator(data),
            media_type="text/event-stream",
            headers=SSE_HEADERS,
        )
    return provider_manager.generate_syllabus(data)
