from typing import Literal

from pydantic import BaseModel


class SourceDocument(BaseModel):
    course_id: int
    course_title: str

    module_id: int
    module_title: str

    lesson_id: int
    lesson_title: str

    source_type: Literal["lesson_content"] = "lesson_content"
    source_key: int

    text: str
    content_hash: str