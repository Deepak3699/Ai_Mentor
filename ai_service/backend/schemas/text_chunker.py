from pydantic import Field, field_validator

from backend.schemas.lessons import APIRequest


class ChunkTextRequest(APIRequest):
    text: str = Field(..., min_length=1, max_length=20_000)
    course: str | None = Field(None, max_length=100)
    module: str | None = Field(None, max_length=100)
    lesson: str | None = Field(None, max_length=100)
    page_range: tuple[int, int] | None = None

    @field_validator("page_range")
    @classmethod
    def validate_page_range(cls, value):
        if value is not None and (value[0] < 1 or value[0] > value[1]):
            raise ValueError("page_range must contain an ordered positive range")
        return value


class HeadingPathResponse(APIRequest):
    course: str | None
    module: str | None
    lesson: str | None
    headings: list[str]


class TextChunkResponse(APIRequest):
    index: int = Field(..., ge=0)
    text: str
    heading_path: HeadingPathResponse
    page_range: tuple[int, int] | None
    token_estimate: int = Field(..., ge=0)
    content_hash: str = Field(..., min_length=64, max_length=64)
    embedding_text: str


class ChunkTextResponse(APIRequest):
    chunk_count: int = Field(..., ge=0)
    chunks: list[TextChunkResponse]
