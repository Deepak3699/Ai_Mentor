import json

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from backend.schemas.assistant import AssistantRequest, AssistantResponse
from backend.services.assistant_service import (
    generate_assistant_response,
    stream_assistant_response,
)
from backend.utils.service_auth import verify_service_key

router = APIRouter()
SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def _assistant_sse_generator(data: AssistantRequest):
    for event in stream_assistant_response(data):
        yield f"data: {json.dumps(event)}\n\n"


@router.post("/assistant/chat/stream", dependencies=[Depends(verify_service_key)])
def assistant_chat_stream(data: AssistantRequest):
    return StreamingResponse(
        _assistant_sse_generator(data),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.post(
    "/assistant/chat",
    response_model=AssistantResponse,
    dependencies=[Depends(verify_service_key)],
)
def assistant_chat(data: AssistantRequest, request: Request):
    accept = request.headers.get("accept", "") if request is not None else ""
    if "text/event-stream" in accept.lower():
        return StreamingResponse(
            _assistant_sse_generator(data),
            media_type="text/event-stream",
            headers=SSE_HEADERS,
        )
    return generate_assistant_response(data)
