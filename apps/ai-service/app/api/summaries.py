import logging
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.summarization.summarizer import (
    NewsSummaryRequest,
    NewsSummaryResponse,
    NewsSummaryServiceError,
    summarize_issue,
    summarize_news_issue,
)

router = APIRouter(prefix="/summaries", tags=["summaries"])
logger = logging.getLogger("ai_service.summaries")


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


@router.post("/news", response_model=NewsSummaryResponse)
def create_news_summary(
    payload: NewsSummaryRequest,
    request: Request,
) -> NewsSummaryResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "NEWS_SUMMARY")
    started_at = time.perf_counter()
    logger.info(
        "[summary][%s] endpoint_received request_id=%s user_id=%s request_type=%s issue_id=%s issue_type=%s articles=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        payload.issue_id,
        payload.issue_type,
        len(payload.articles),
    )

    try:
        result = summarize_news_issue(payload, trace_id=trace_id)
    except NewsSummaryServiceError as exc:
        logger.warning(
            "[summary][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[summary][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected news summary failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[summary][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f warnings=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        ",".join(result.warnings) or "-",
    )
    return result
