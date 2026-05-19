from __future__ import annotations

import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.config import settings
from app.personalization.personalized_summary_service import PersonalizedPersona


RECOMMENDATION_REASON_PROMPT_VERSION = "recommendation-reason-v1"
LLM_RECOMMENDATION_REASON_SOURCE = "llm-recommendation-reason-v1"
FALLBACK_RULE_SOURCE = "fallback-rule-v1"
RECOMMENDATION_REASON_MAX_CHARS = 150
RECOMMENDATION_REASON_MAX_COMPLETION_TOKENS = 1400
RECOMMENDATION_REASON_REASONING_EFFORT = "low"
EMPTY_LLM_CONTENT_ERROR = "LLM response content is empty."

logger = logging.getLogger("ai_service.personalization.recommendation_reason")


class RecommendationReasonIssue(BaseModel):
    issue_id: str
    title_ko: str
    summary_ko: str | None = None
    country_name: str | None = None
    category: str | None = None
    matched_label: str | None = None
    matched_group: str | None = None
    relevance_score: float | None = None
    importance_score: float | None = None

    @field_validator(
        "issue_id",
        "title_ko",
        "summary_ko",
        "country_name",
        "category",
        "matched_label",
        "matched_group",
        mode="before",
    )
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        if value is None:
            return ""
        return str(value).strip()

    @model_validator(mode="after")
    def validate_issue(self) -> "RecommendationReasonIssue":
        if not self.issue_id:
            raise ValueError("issue_id is required.")
        if not self.title_ko:
            raise ValueError("title_ko is required.")
        return self


class RecommendationReasonGeneration(BaseModel):
    language: str = "ko"
    prompt_version: str = RECOMMENDATION_REASON_PROMPT_VERSION
    max_chars: int = RECOMMENDATION_REASON_MAX_CHARS

    @field_validator("language", "prompt_version", mode="before")
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        normalized = str(value or "").strip()
        return normalized

    @field_validator("max_chars", mode="before")
    @classmethod
    def normalize_max_chars(cls, value: int | str | None) -> int:
        if value is None or value == "":
            return RECOMMENDATION_REASON_MAX_CHARS
        return int(value)

    @model_validator(mode="after")
    def validate_generation(self) -> "RecommendationReasonGeneration":
        if not self.language:
            self.language = "ko"
        if not self.prompt_version:
            self.prompt_version = RECOMMENDATION_REASON_PROMPT_VERSION
        self.max_chars = min(max(self.max_chars, 80), 220)
        return self


class RecommendationReasonRequest(BaseModel):
    persona: PersonalizedPersona
    issues: list[RecommendationReasonIssue]
    generation: RecommendationReasonGeneration = Field(
        default_factory=RecommendationReasonGeneration
    )

    @model_validator(mode="after")
    def validate_recommendation_payload(self) -> "RecommendationReasonRequest":
        if not self.issues:
            raise ValueError("issues is required.")
        self.issues = self.issues[:10]
        return self


class RecommendationReasonItem(BaseModel):
    issue_id: str
    recommendation_reason: str


class RecommendationReasonResponse(BaseModel):
    reasons: list[RecommendationReasonItem]
    prompt_version: str = RECOMMENDATION_REASON_PROMPT_VERSION
    model: str
    source: str = FALLBACK_RULE_SOURCE
    warnings: list[str] = Field(default_factory=list)


class RecommendationReasonServiceError(RuntimeError):
    """Raised when recommendation reason generation cannot return valid text."""


def generate_recommendation_reasons(
    request_payload: RecommendationReasonRequest,
    trace_id: str | None = None,
) -> RecommendationReasonResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        result = generate_recommendation_reason_stub(request_payload)
        result.warnings = [*result.warnings, "stub_provider"]
        logger.info(
            "[recommendation-reason][%s] fallback_done issues=%s total_ms=%.1f reason=stub_provider",
            trace_id or "-",
            len(request_payload.issues),
            (time.perf_counter() - started_at) * 1000,
        )
        return result

    if not settings.gms_key.strip():
        raise RecommendationReasonServiceError("GMS_KEY is not configured.")

    generated_reasons = _generate_llm_reasons(request_payload, trace_id=trace_id)
    warnings = _inspect_generated_reasons(request_payload, generated_reasons)
    result = RecommendationReasonResponse(
        reasons=generated_reasons,
        prompt_version=request_payload.generation.prompt_version,
        model=settings.openai_explanation_model,
        source=LLM_RECOMMENDATION_REASON_SOURCE,
        warnings=warnings,
    )
    logger.info(
        "[recommendation-reason][%s] llm_reasons_done issues=%s total_ms=%.1f warnings=%s",
        trace_id or "-",
        len(result.reasons),
        (time.perf_counter() - started_at) * 1000,
        ",".join(warnings) or "-",
    )
    return result


def generate_recommendation_reason_stub(
    request_payload: RecommendationReasonRequest,
) -> RecommendationReasonResponse:
    persona = request_payload.persona
    reasons = [
        RecommendationReasonItem(
            issue_id=issue.issue_id,
            recommendation_reason=_limit_text(
                _build_stub_reason(issue, persona),
                request_payload.generation.max_chars,
            ),
        )
        for issue in request_payload.issues
    ]
    return RecommendationReasonResponse(
        reasons=reasons,
        prompt_version=request_payload.generation.prompt_version,
        model="stub",
        source=FALLBACK_RULE_SOURCE,
        warnings=["stub_response"],
    )


def _build_stub_reason(
    issue: RecommendationReasonIssue,
    persona: PersonalizedPersona,
) -> str:
    matched_label = issue.matched_label or _first_persona_label(persona)
    category = issue.category if issue.category not in {"일반", "기타"} else ""
    if persona.perspective_type == "COMPANY":
        if matched_label and category:
            return f"회사 프로필의 {matched_label} 키워드와 {category} 흐름이 함께 보여 추천했어요."
        if matched_label:
            return f"회사 프로필의 {matched_label} 키워드와 연결해볼 만해 추천했어요."
        return "회사 관점에서 리스크나 기회 신호를 점검해볼 만해 추천했어요."
    if matched_label and category:
        return f"{matched_label} 관심사와 {category} 흐름이 맞닿아 추천했어요."
    if matched_label:
        return f"{matched_label} 관심사와 연결해서 살펴볼 만해 추천했어요."
    return "현재 프로필과 가까운 최근 주요 이슈라 추천했어요."


def _first_persona_label(persona: PersonalizedPersona) -> str:
    if persona.perspective_type == "COMPANY" and persona.company_profile:
        keywords = getattr(persona.company_profile, "keywords", None)
        if keywords:
            for values in [
                keywords.industries,
                keywords.business_models,
                keywords.customers,
                keywords.sensitive_issues,
                keywords.risks,
                keywords.opportunities,
            ]:
                label = _first_option_label(values)
                if label:
                    return label
        return ""
    if persona.person_profile:
        for values in [
            persona.person_profile.roles,
            persona.person_profile.industries,
            persona.person_profile.interest_topics,
            persona.person_profile.asset_topics,
        ]:
            label = _first_option_label(values)
            if label:
                return label
    return ""


def _first_option_label(values: list[object]) -> str:
    for item in values or []:
        label = getattr(item, "label", None) or getattr(item, "code", None)
        if label:
            return str(label).strip()
    return ""


def _generate_llm_reasons(
    request_payload: RecommendationReasonRequest,
    trace_id: str | None = None,
) -> list[RecommendationReasonItem]:
    response_payload = _request_chat_completion(request_payload, trace_id=trace_id)
    try:
        content = _extract_message_content(response_payload)
        parsed = json.loads(_cleanup_json_text(content))
    except (json.JSONDecodeError, AttributeError) as exc:
        raise RecommendationReasonServiceError("Invalid LLM JSON response.") from exc

    raw_reasons = parsed.get("reasons")
    if not isinstance(raw_reasons, list):
        raise RecommendationReasonServiceError("LLM response reasons are invalid.")

    reasons_by_id: dict[str, str] = {}
    for item in raw_reasons:
        if not isinstance(item, dict):
            continue
        issue_id = str(item.get("issue_id") or "").strip()
        reason = _cleanup_generated_text(item.get("recommendation_reason", ""))
        if issue_id and reason:
            reasons_by_id[issue_id] = reason

    result: list[RecommendationReasonItem] = []
    for issue in request_payload.issues:
        reason = reasons_by_id.get(issue.issue_id)
        if not reason:
            continue
        result.append(
            RecommendationReasonItem(
                issue_id=issue.issue_id,
                recommendation_reason=_limit_text(
                    reason,
                    request_payload.generation.max_chars,
                ),
            )
        )

    if not result:
        raise RecommendationReasonServiceError(EMPTY_LLM_CONTENT_ERROR)
    return result


def _request_chat_completion(
    request_payload: RecommendationReasonRequest,
    trace_id: str | None = None,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_explanation_model,
        "reasoning_effort": RECOMMENDATION_REASON_REASONING_EFFORT,
        "max_completion_tokens": RECOMMENDATION_REASON_MAX_COMPLETION_TOKENS,
        "response_format": {
            "type": "json_schema",
            "json_schema": _recommendation_reason_response_schema(),
        },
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
        logger.info(
            "[recommendation-reason][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s total_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_explanation_model,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise RecommendationReasonServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise RecommendationReasonServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise RecommendationReasonServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise RecommendationReasonServiceError(
            "LLM returned malformed JSON payload."
        ) from exc


def _build_messages(
    request_payload: RecommendationReasonRequest,
) -> list[dict[str, str]]:
    system_prompt = """
당신은 한국어 뉴스 서비스의 맞춤 이슈 추천 이유 작성자입니다.
입력으로 제공된 페르소나와 추천 후보 이슈 정보만 근거로 사용하세요.
입력에 없는 사실, 수치, 전망, 투자 판단, 기사 출처는 만들지 마세요.

출력은 JSON만 반환하세요.
issues 배열의 각 issue_id마다 reasons 항목을 1개씩 작성하세요.
recommendation_reason은 한국어 한 문장, 80~150자 이내로 작성하세요.
추천 이유는 "왜 이 사용자/회사 프로필에 이 이슈가 추천됐는지"를 설명해야 합니다.
이슈 제목이나 요약을 그대로 반복하지 말고, 프로필의 관심 축과 이슈의 관찰 포인트가 어떻게 이어지는지 말하세요.
PERSON 관점에서는 커리어 상태, 직무/산업 관심, 일반 관심 topic, 자산 topic 중 관련성이 가장 높은 축을 1개만 고르세요.
COMPANY 관점에서는 비용, 규제, 고객 수요, 공급망, 사업 리스크 또는 기회 중 관련성이 가장 높은 축을 1개만 고르세요.
관련성이 약하면 "직접 연결은 크지 않지만"처럼 조심스럽게 표현하세요.
추천 점수나 중요도 점수를 그대로 언급하지 마세요.
사용자를 "당신"이라고 부르지 마세요.
문체는 차분한 존댓말로 쓰되, 카드 안의 짧은 설명처럼 자연스럽게 작성하세요.
마크다운, 번호 목록, 이모지, 출처 URL은 쓰지 마세요.
""".strip()
    user_prompt = json.dumps(
        {
            "persona": request_payload.persona.model_dump(),
            "issues": [issue.model_dump() for issue in request_payload.issues],
            "generation": request_payload.generation.model_dump(),
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _recommendation_reason_response_schema() -> dict[str, object]:
    return {
        "name": "recommendation_reason_response",
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "reasons": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "properties": {
                            "issue_id": {"type": "string"},
                            "recommendation_reason": {"type": "string"},
                        },
                        "required": ["issue_id", "recommendation_reason"],
                    },
                }
            },
            "required": ["reasons"],
        },
        "strict": True,
    }


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise RecommendationReasonServiceError("LLM response does not contain choices.")

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise RecommendationReasonServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise RecommendationReasonServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise RecommendationReasonServiceError(f"LLM refusal: {refusal.strip()}")

    content = message.get("content")
    if isinstance(content, str) and content.strip():
        return content

    if isinstance(content, list):
        collected_parts: list[str] = []
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                collected_parts.append(item["text"])
        if collected_parts:
            return "".join(collected_parts)

    raise RecommendationReasonServiceError(EMPTY_LLM_CONTENT_ERROR)


def _cleanup_json_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("json"):
            normalized = normalized[4:]
    return normalized.strip()


def _cleanup_generated_text(value: str) -> str:
    normalized = str(value or "").strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    normalized = re.sub(r"\s+", " ", normalized)
    return normalized.strip()


def _inspect_generated_reasons(
    request_payload: RecommendationReasonRequest,
    reasons: list[RecommendationReasonItem],
) -> list[str]:
    warnings: list[str] = []
    requested_ids = {issue.issue_id for issue in request_payload.issues}
    returned_ids = {reason.issue_id for reason in reasons}
    missing_ids = requested_ids - returned_ids
    if missing_ids:
        warnings.append("missing_reason")
    if any(
        len(reason.recommendation_reason) > request_payload.generation.max_chars
        for reason in reasons
    ):
        warnings.append("reason_too_long")
    return warnings


def _limit_text(value: str, max_chars: int) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if len(normalized) <= max_chars:
        return normalized

    clipped = normalized[:max_chars].rstrip()
    return clipped.rstrip(" ,.;:") + "..."
