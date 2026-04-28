import logging
import time

from fastapi import APIRouter, HTTPException, Request

from app.chatbot.intent_service import (
    IntentParseRequest,
    IntentParseResult,
    IntentParseServiceError,
    parse_intent,
)
from app.core.config import settings

router = APIRouter(prefix="/chat", tags=["chat"])
logger = logging.getLogger("ai_service.chat")


@router.post("/intent-parse", response_model=IntentParseResult)
def parse_chat_intent(
    payload: IntentParseRequest,
    request: Request,
) -> IntentParseResult:
    trace_id = request.headers.get("x-chatbot-trace-id", "-")
    started_at = time.perf_counter()
    logger.info(
        "[chatbot][ai][%s] endpoint_received message_length=%s",
        trace_id,
        len(payload.message),
    )
    try:
        result = parse_intent(payload, trace_id=trace_id)
    except IntentParseServiceError as exc:
        logger.warning(
            "[chatbot][ai][%s] endpoint_failed total_ms=%.1f detail=%s",
            trace_id,
            (time.perf_counter() - started_at) * 1000,
            str(exc),
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "[chatbot][ai][%s] endpoint_unexpected total_ms=%.1f",
            trace_id,
            (time.perf_counter() - started_at) * 1000,
        )
        raise HTTPException(
            status_code=503,
            detail=f"Unexpected intent parse failure: {exc.__class__.__name__}",
        ) from exc

    if (
        result.confidence < settings.chat_intent_min_confidence
        or result.fallback_recommended
    ):
        result.fallback_recommended = True

    logger.info(
        "[chatbot][ai][%s] endpoint_completed total_ms=%.1f confidence=%.2f fallback=%s",
        trace_id,
        (time.perf_counter() - started_at) * 1000,
        result.confidence,
        result.fallback_recommended,
    )

    return result
