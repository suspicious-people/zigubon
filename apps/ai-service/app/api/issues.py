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
from app.personalization.recommendation_reason_service import (
    RecommendationReasonRequest,
    RecommendationReasonResponse,
    RecommendationReasonServiceError,
    generate_recommendation_reasons,
)
from app.personalization.country_impact_service import (
    IssueCountryImpactRequest,
    IssueCountryImpactResponse,
    IssueCountryImpactSelectionRequest,
    IssueCountryImpactSelectionResponse,
    IssueCountryImpactServiceError,
    generate_issue_country_impact,
    generate_issue_country_impact_selection,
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


@router.post(
    "/personalized-recommendation-reasons",
    response_model=RecommendationReasonResponse,
)
def create_personalized_recommendation_reasons(
    payload: RecommendationReasonRequest,
    request: Request,
) -> RecommendationReasonResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get(
        "x-ai-request-type",
        "PERSONALIZED_RECOMMENDATION_REASONS",
    )
    started_at = time.perf_counter()
    logger.info(
        "[recommendation-reason][%s] endpoint_received request_id=%s user_id=%s request_type=%s persona_id=%s issue_count=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        payload.persona.persona_id or "-",
        len(payload.issues),
    )

    try:
        result = generate_recommendation_reasons(payload, trace_id=trace_id)
    except RecommendationReasonServiceError as exc:
        logger.warning(
            "[recommendation-reason][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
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
            "[recommendation-reason][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected recommendation reason failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[recommendation-reason][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f source=%s reason_count=%s warnings=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        result.source,
        len(result.reasons),
        ",".join(result.warnings) or "-",
    )
    return result


@router.post(
    "/country-impact-selection",
    response_model=IssueCountryImpactSelectionResponse,
)
def create_country_impact_selection(
    payload: IssueCountryImpactSelectionRequest,
    request: Request,
) -> IssueCountryImpactSelectionResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get(
        "x-ai-request-type",
        "ISSUE_COUNTRY_IMPACT_SELECTION",
    )
    started_at = time.perf_counter()
    logger.info(
        "[issue-country-impact-selection][%s] endpoint_received request_id=%s user_id=%s request_type=%s issue_title_length=%s article_count=%s candidate_count=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.issue_title),
        len(payload.articles),
        len(payload.candidate_countries),
    )

    try:
        result = generate_issue_country_impact_selection(payload, trace_id=trace_id)
    except IssueCountryImpactServiceError as exc:
        logger.warning(
            "[issue-country-impact-selection][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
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
            "[issue-country-impact-selection][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected country impact selection failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[issue-country-impact-selection][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f source=%s country_count=%s warnings=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        result.source,
        len(result.countries),
        ",".join(result.warnings) or "-",
    )
    return result


@router.post("/country-impact", response_model=IssueCountryImpactResponse)
def create_country_impact(
    payload: IssueCountryImpactRequest,
    request: Request,
) -> IssueCountryImpactResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get(
        "x-ai-request-type",
        "ISSUE_COUNTRY_IMPACT",
    )
    started_at = time.perf_counter()
    logger.info(
        "[issue-country-impact][%s] endpoint_received request_id=%s user_id=%s request_type=%s country=%s issue_title_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        payload.country.code,
        len(payload.issue_title),
    )

    try:
        result = generate_issue_country_impact(payload, trace_id=trace_id)
    except IssueCountryImpactServiceError as exc:
        logger.warning(
            "[issue-country-impact][%s] endpoint_failed request_id=%s user_id=%s request_type=%s total_ms=%.1f detail=%s",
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
            "[issue-country-impact][%s] endpoint_unexpected request_id=%s user_id=%s request_type=%s total_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected country impact failure: {exc.__class__.__name__}",
        ) from exc

    logger.info(
        "[issue-country-impact][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f source=%s description_length=%s warnings=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        result.source,
        len(result.description),
        ",".join(result.warnings) or "-",
    )
    return result
