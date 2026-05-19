from __future__ import annotations

import logging
import time

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from pydantic import BaseModel

from app.core.config import settings
from app.db.repos.article_repo import (
    TITLE_TRANSLATION_PROCESSING,
    find_article_title_translation_state,
    transition_article_title_translation_to_processing,
)
from app.jobs.on_demand_article_title_translation import (
    run_on_demand_article_title_translation,
)

router = APIRouter(prefix="/articles", tags=["articles"])
logger = logging.getLogger("ai_service.articles")


class ArticleTitleTranslationRequestResponse(BaseModel):
    article_id: str
    previous_status: str | None = None
    next_status: str
    job_created: bool
    duplicate_prevented: bool
    retryable: bool


@router.post(
    "/{article_id}/title-translation/request",
    response_model=ArticleTitleTranslationRequestResponse,
)
def request_article_title_translation(
    article_id: str,
    background_tasks: BackgroundTasks,
    request: Request,
) -> ArticleTitleTranslationRequestResponse:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    request_id = request.headers.get("x-request-id", "-")
    user_id = request.headers.get("x-user-id", "anonymous")
    request_type = request.headers.get(
        "x-ai-request-type",
        "ARTICLE_TITLE_TRANSLATION",
    )
    started_at = time.perf_counter()

    current_state = find_article_title_translation_state(article_id)
    if current_state is None:
        logger.info(
            "[title-translation][on-demand] request_completed trace_id=%s request_id=%s user_id=%s request_type=%s article_id=%s result=not_found elapsed_ms=%.1f",
            trace_id,
            request_id,
            user_id,
            request_type,
            article_id,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(status_code=404, detail="Article not found.")

    previous_status = _normalize_status(current_state.get("status"))
    retry_failed = settings.article_title_translation_retry_failed
    transitioned = transition_article_title_translation_to_processing(
        article_id,
        retry_failed=retry_failed,
    )

    if transitioned is not None:
        next_status = _normalize_status(transitioned.get("status"))
        response = ArticleTitleTranslationRequestResponse(
            article_id=article_id,
            previous_status=_normalize_status(
                transitioned.get("previous_status"),
            ),
            next_status=next_status,
            job_created=True,
            duplicate_prevented=False,
            retryable=_is_retryable(previous_status, retry_failed),
        )
        background_tasks.add_task(
            run_on_demand_article_title_translation,
            article_id,
        )
        _log_request_result(
            trace_id,
            request_id,
            user_id,
            request_type,
            response,
            started_at,
        )
        return response

    next_state = find_article_title_translation_state(article_id)
    next_status = _normalize_status(
        next_state.get("status") if next_state else previous_status,
    )
    response = ArticleTitleTranslationRequestResponse(
        article_id=article_id,
        previous_status=previous_status,
        next_status=next_status,
        job_created=False,
        duplicate_prevented=next_status == TITLE_TRANSLATION_PROCESSING,
        retryable=_is_retryable(next_status, retry_failed),
    )
    _log_request_result(
        trace_id,
        request_id,
        user_id,
        request_type,
        response,
        started_at,
    )
    return response


def _normalize_status(value: object) -> str:
    status = str(value or "").strip().upper()
    return status or "PENDING"


def _is_retryable(status: str, retry_failed: bool) -> bool:
    return retry_failed and status in {"FAILED", "SKIPPED"}


def _log_request_result(
    trace_id: str,
    request_id: str,
    user_id: str,
    request_type: str,
    response: ArticleTitleTranslationRequestResponse,
    started_at: float,
) -> None:
    logger.info(
        "[title-translation][on-demand] request_completed trace_id=%s request_id=%s user_id=%s request_type=%s requested_article_id=%s previous_status=%s next_status=%s job_created=%s duplicate_prevented=%s retryable=%s elapsed_ms=%.1f",
        trace_id,
        request_id,
        user_id,
        request_type,
        response.article_id,
        response.previous_status or "-",
        response.next_status,
        response.job_created,
        response.duplicate_prevented,
        response.retryable,
        (time.perf_counter() - started_at) * 1000,
    )
