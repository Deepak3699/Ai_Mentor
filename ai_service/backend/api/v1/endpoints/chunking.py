from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, status

from backend.config import (
    RAG_CHUNK_OVERLAP,
    RAG_CHUNK_SIZE,
    RAG_MAX_UPLOAD_BYTES,
)
from backend.schemas.text_chunker import ChunkTextRequest, ChunkTextResponse
from backend.utils.service_auth import verify_service_key
from backend.utils.text_chunker import ChunkConfig, SourceDocument, chunk

router = APIRouter()


@router.post(
    "/chunk-text",
    response_model=ChunkTextResponse,
    dependencies=[Depends(verify_service_key)],
)
def chunk_text(data: ChunkTextRequest):
    if len(data.text.encode("utf-8")) > RAG_MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Text exceeds the configured document size limit.",
        )

    chunks = chunk(
        SourceDocument(
            text=data.text,
            course=data.course,
            module=data.module,
            lesson=data.lesson,
            page_range=data.page_range,
        ),
        ChunkConfig(
            chunk_size=RAG_CHUNK_SIZE,
            chunk_overlap=RAG_CHUNK_OVERLAP,
        ),
    )

    return {
        "chunk_count": len(chunks),
        "chunks": [asdict(item) for item in chunks],
    }
