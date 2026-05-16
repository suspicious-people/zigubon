import logging
import time

from fastapi import APIRouter, Request

from app.personas.company_context_draft_service import (
    CompanyContextDraftRequest,
    CompanyContextDraftResponse,
    generate_company_context_draft,
)

router = APIRouter(prefix="/personas", tags=["personas"])
logger = logging.getLogger("ai_service.personas")


@router.post("/company-context/draft", response_model=CompanyContextDraftResponse)
def create_company_context_draft(
    payload: CompanyContextDraftRequest,
    request: Request,
) -> CompanyContextDraftResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get("x-ai-request-type", "COMPANY_CONTEXT_DRAFT")
    started_at = time.perf_counter()
    logger.info(
        "[personas][company-context-draft][%s] endpoint_received request_id=%s user_id=%s request_type=%s company_name_length=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        len(payload.companyName),
    )

    result = generate_company_context_draft(payload, trace_id=trace_id)

    logger.info(
        "[personas][company-context-draft][%s] endpoint_completed request_id=%s user_id=%s request_type=%s total_ms=%.1f sources=%s context_length=%s warnings=%s",
        trace_id,
        request_id,
        user_id,
        request_type,
        (time.perf_counter() - started_at) * 1000,
        len(result.sources),
        len(result.companyContext),
        len(result.warnings),
    )
    return result
