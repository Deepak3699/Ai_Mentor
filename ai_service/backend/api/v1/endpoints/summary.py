from fastapi import APIRouter

from backend.schemas.summary import SummaryRequest, SummaryResponse
from backend.services.providers import manager as provider_manager

router = APIRouter()


@router.post("/generate-summary", response_model=SummaryResponse)
def generate_summary(data: SummaryRequest) -> SummaryResponse:
    """Return an introduction paragraph and key concepts for a topic."""
    return provider_manager.generate_summary(data)