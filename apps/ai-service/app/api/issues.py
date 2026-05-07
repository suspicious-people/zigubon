import logging
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.clustering.cluster_builder import build_issue_clusters
from app.personalization.personalized_summary_service import (
    PersonalizedSummaryRequest,
    PersonalizedSummaryResponse,
    PersonalizedSummaryServiceError,
    generate_personalized_summary,
)

router = APIRouter(prefix="/issues", tags=["issues"])
logger = logging.getLogger("ai_service.issues")


class IssueResponse(BaseModel):
    id: str
    title: str
    summary: str


@router.get("", response_model=list[IssueResponse])
def list_issues() -> list[IssueResponse]:
    clusters = build_issue_clusters()
    return [
        IssueResponse(
            id=cluster["id"],
            title=cluster["title"],
            summary=cluster["summary"],
        )
        for cluster in clusters
    ]


@router.post("/personalized-summary", response_model=PersonalizedSummaryResponse)
def create_personalized_summary(
    payload: PersonalizedSummaryRequest,
    request: Request,
) -> PersonalizedSummaryResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get(
        "x-ai-request-type",
        "PERSONALIZED_ISSUE_SUMMARY",
    )
    started_at = time.perf_counter()
    logger.info(
        "[personalized-summary][%s] endpoint_received request_id=%s user_id=%s request_type=%s issue_id=%s issue_type=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        payload.issue.issue_id,
        payload.issue.issue_type,
    )

    try:
        result = generate_personalized_summary(payload, trace_id=trace_id)
    except PersonalizedSummaryServiceError as exc:
        logger.warning(
            "[personalized-summary][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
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
            "[personalized-summary][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected personalized summary failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[personalized-summary][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f source=%s content_length=%s warnings=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        result.source,
        len(result.content),
        ",".join(result.warnings) or "-",
    )
    return result
