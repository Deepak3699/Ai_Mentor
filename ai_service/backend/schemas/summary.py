from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


class SummaryRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=200)

    @field_validator("topic")
    @classmethod
    def topic_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("topic must not be blank")
        return value


class SummaryResponse(BaseModel):
    introduction: str = Field(..., min_length=1)
    key_concepts: list[str] = Field(..., min_length=1)

    @field_validator("introduction")
    @classmethod
    def intro_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("introduction must not be blank")
        return value

    @field_validator("key_concepts")
    @classmethod
    def concepts_not_blank(cls, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if item and item.strip()]
        if not cleaned:
            raise ValueError("key_concepts must contain at least one item")
        return cleaned