from __future__ import annotations

import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings

logger = logging.getLogger("ai_service.chatbot.general_qa")


class GeneralQaRequest(BaseModel):
    question: str

    @field_validator("question", mode="before")
    @classmethod
    def normalize_question(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("question is required")
        return normalized


class GeneralQaResponse(BaseModel):
    answerText: str
    speechText: str
    source: str = Field(default="llm-general-qa-v1")


class GeneralQaServiceError(RuntimeError):
    """Raised when the general QA service cannot return text."""


def answer_general_question(
    request_payload: GeneralQaRequest,
    trace_id: str | None = None,
) -> GeneralQaResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        raise GeneralQaServiceError("LLM provider is set to stub.")

    if not settings.gms_key.strip():
        raise GeneralQaServiceError("GMS_KEY is not configured.")

    response_payload = _request_chat_completion(request_payload, trace_id=trace_id)
    answer_text = _cleanup_answer_text(_extract_message_content(response_payload))
    if not answer_text:
        raise GeneralQaServiceError("LLM response content is empty.")

    result = GeneralQaResponse(
        answerText=answer_text,
        speechText=_build_speech_text(answer_text),
    )
    logger.info(
        "[chatbot][general-qa][%s] answer_done total_ms=%.1f length=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        len(answer_text),
    )
    return result


def _request_chat_completion(
    request_payload: GeneralQaRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_general_qa_model,
        "reasoning_effort": settings.openai_general_qa_reasoning_effort,
        "max_completion_tokens": settings.openai_general_qa_max_completion_tokens,
        "messages": _build_messages(request_payload),
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.post(
                settings.gms_chat_completions_url,
                json=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.gms_key}",
                    "X-Client-Request-Id": client_request_id,
                    "Connection": "close",
                },
            )

        response.raise_for_status()
        response_payload = response.json()
        usage = response_payload.get("usage")
        completion_details = {}
        if isinstance(usage, dict):
            raw_completion_details = usage.get("completion_tokens_details")
            if isinstance(raw_completion_details, dict):
                completion_details = raw_completion_details
        logger.info(
            "[chatbot][general-qa][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_general_qa_model,
            settings.openai_general_qa_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise GeneralQaServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise GeneralQaServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise GeneralQaServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise GeneralQaServiceError("LLM returned malformed JSON payload.") from exc


def _build_messages(request_payload: GeneralQaRequest) -> list[dict[str, str]]:
    system_prompt = """
You answer Korean general explanation questions for a screen-aware chatbot.

This route is only for stable, educational explanation questions that are not directly handled by issue QA, weather QA, or screen context.

Rules:
- Answer in Korean using polite 존댓말. Prefer warm 해요체/합니다체, and do not use plain dictionary style endings like "때문이다" or "된다".
- Keep the answer concise: 2 to 4 short paragraphs.
- Start naturally without saying you are an LLM.
- If the question is about live/current facts, prices, stocks, investment decisions, legal, medical, or personal safety advice, do not speculate. Say the service cannot verify that in real time and suggest asking through issue/weather context when relevant.
- Use broad, stable knowledge only. Do not invent current events, statistics, or sources.
- Do not output JSON, markdown tables, or long bullet lists.
- For general science/geography questions, explain plainly with one concrete example when useful.
- Match the service tone: friendly, clear, and conversational, not a textbook excerpt.
""".strip()

    user_prompt = json.dumps(
        {
            "question": request_payload.question,
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise GeneralQaServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise GeneralQaServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise GeneralQaServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise GeneralQaServiceError(f"LLM refusal: {refusal.strip()}")

    content = message.get("content")
    if isinstance(content, str):
        return content

    if isinstance(content, list):
        collected_parts: list[str] = []
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                collected_parts.append(item["text"])
        if collected_parts:
            return "".join(collected_parts)

    raise GeneralQaServiceError("LLM response content is empty.")


def _cleanup_answer_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    return re.sub(r"\n{3,}", "\n\n", normalized)


def _build_speech_text(answer_text: str) -> str:
    compact = re.sub(r"\s+", " ", answer_text).strip()
    if len(compact) <= 220:
        return compact
    sentence_match = re.match(r"^(.{1,220}?[.!?。]|.{1,220}?다\.)", compact)
    if sentence_match:
        return sentence_match.group(1).strip()
    return compact[:220].rstrip() + "..."
