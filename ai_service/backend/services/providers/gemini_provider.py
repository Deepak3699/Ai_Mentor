from __future__ import annotations

import json
import sys
from typing import Any

from google import genai
from google.genai import types

from backend.config import (
    GEMINI_API_KEY,
    GEMINI_EXPLAIN_MODEL,
    GEMINI_MODEL,
    LLM_TIMEOUT_SECONDS,
)
from backend.schemas import SyllabusRequest
from backend.services.providers.base import (
    UNTRUSTED_INPUT_INSTRUCTION,
    BaseAIProvider,
    serialize_user_data,
)
from backend.utils.logging_utils import log_event, short_error

gemini_client = (
    genai.Client(
        api_key=GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=LLM_TIMEOUT_SECONDS * 1000),
    )
    if GEMINI_API_KEY
    else None
)


def get_gemini_client():
    """Retrieve gemini_client, respecting test monkeypatching/patching on api module."""
    api_mod = sys.modules.get("api") or sys.modules.get("backend.api")
    if api_mod is not None and hasattr(api_mod, "gemini_client"):
        return api_mod.gemini_client
    return gemini_client


def generate_gemini_content(
    system_instruction: str,
    user_data: dict[str, Any],
    model: str = GEMINI_MODEL,
    **kwargs: Any,
) -> Any:
    """Generate content with Gemini and return the SDK response."""
    client = get_gemini_client()
    if client is None:
        raise RuntimeError("Gemini client is not configured.")

    timeout_seconds = kwargs.get("timeout") or LLM_TIMEOUT_SECONDS
    config_options: dict[str, Any] = {
        "system_instruction": system_instruction,
        "http_options": types.HttpOptions(timeout=int(timeout_seconds * 1000)),
    }
    temperature = kwargs.get("temperature")
    if temperature is not None:
        config_options["temperature"] = temperature

    return client.models.generate_content(
        model=model,
        contents=serialize_user_data(user_data),
        config=types.GenerateContentConfig(**config_options),
    )


def generate_gemini_chat_content(
    system_instruction: str,
    contents: list[dict[str, Any]],
    model: str = GEMINI_MODEL,
):
    """Generate a Gemini response using structured conversation history."""
    client = get_gemini_client()
    return client.models.generate_content(
        model=model,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            http_options=types.HttpOptions(timeout=LLM_TIMEOUT_SECONDS * 1000),
        ),
    )


class GeminiProvider(BaseAIProvider):
    """Primary AI provider implementation utilizing Google Gemini."""

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return GEMINI_MODEL

    @property
    def code_model_name(self) -> str:
        return GEMINI_EXPLAIN_MODEL

    def _generate_raw_completion(
        self,
        system_instruction: str,
        user_data: dict[str, Any],
        **kwargs: Any,
    ) -> str:
        """Call Gemini and return the raw response text.

        ``max_tokens`` is intentionally ignored: output-token caps can truncate
        Gemini thinking models, so the model's own limits apply.
        """
        response = generate_gemini_content(
            system_instruction,
            user_data,
            **kwargs,
        )
        return response.text or ""


from collections.abc import Iterator


def stream_gemini_content(
    system_instruction: str, user_data: dict[str, Any], model: str = GEMINI_MODEL
) -> Iterator[str]:
    client = get_gemini_client()
    stream = client.models.generate_content_stream(
        model=model,
        contents=serialize_user_data(user_data),
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            http_options=types.HttpOptions(timeout=LLM_TIMEOUT_SECONDS * 1000),
        ),
    )
    for chunk in stream:
        text = getattr(chunk, "text", None)
        if text:
            yield text


def stream_gemini_chat_content(
    system_instruction: str, contents: list[dict[str, Any]], model: str = GEMINI_MODEL
):
    client = get_gemini_client()
    return client.models.generate_content_stream(
        model=model,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            http_options=types.HttpOptions(timeout=LLM_TIMEOUT_SECONDS * 1000),
        ),
    )


def _gemini_stream_syllabus(
    self: GeminiProvider, data: SyllabusRequest
) -> Iterator[dict[str, Any]]:
    system_instruction = f"""
    {UNTRUSTED_INPUT_INSTRUCTION}

    Create a highly structured course syllabus for the course title and category
    provided in the JSON data. Respond with ONLY a valid JSON object, without
    markdown or code fences, using this structure:
    {{
      "modules": [
        {{
          "title": "Module 1: Introduction",
          "lessons": [
            {{
              "title": "Lesson 1: Basics",
              "duration": "5 mins",
              "type": "video"
            }}
          ]
        }}
      ]
    }}

    Create exactly 3 modules, each with exactly 2 lessons. All lesson types
    must be "video".
    """
    user_data = {
        "course_title": data.course_title,
        "category": data.category or "General Education",
    }
    log_event("RUN", "Streaming syllabus with Gemini")
    chunks: list[str] = []
    for piece in stream_gemini_content(system_instruction, user_data):
        chunks.append(piece)
        yield {"type": "chunk", "text": piece}
    text = "".join(chunks).strip()
    if text.startswith("```json"):
        text = text[7:]
    elif text.startswith("```"):
        text = text[3:]
    text = text.removesuffix("```")
    try:
        parsed = json.loads(text.strip())
    except json.JSONDecodeError as json_error:
        log_event(
            "ERROR",
            "Gemini streamed invalid syllabus JSON",
            error=short_error(json_error),
        )
        raise
    yield {"type": "done", "syllabus": parsed}


GeminiProvider.stream_syllabus = _gemini_stream_syllabus
