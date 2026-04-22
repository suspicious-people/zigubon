from fastapi import APIRouter
from pydantic import BaseModel

from app.summarization.summarizer import summarize_issue

router = APIRouter(prefix="/summaries", tags=["summaries"])


class SummaryRequest(BaseModel):
    issue_id: str
    language: str = "ko"


class SummaryResponse(BaseModel):
    issue_id: str
    summary: str


@router.post("", response_model=SummaryResponse)
def create_summary(payload: SummaryRequest) -> SummaryResponse:
    summary = summarize_issue(payload.issue_id, payload.language)
    return SummaryResponse(issue_id=payload.issue_id, summary=summary)
