from __future__ import annotations

import json
import logging
import re
import time
from typing import Literal
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.config import settings


PERSONALIZED_SUMMARY_PROMPT_VERSION = "personalized-impact-rag-v1"
DEFAULT_MAX_CHARS = 320
LLM_PERSONALIZED_SUMMARY_SOURCE = "llm-personalized-impact-rag-v1"
FALLBACK_RULE_SOURCE = "fallback-rule-rag-v1"
PERSONALIZED_SUMMARY_MAX_COMPLETION_TOKENS = 900
PERSONALIZED_SUMMARY_RETRY_MAX_COMPLETION_TOKENS = 1200
PERSONALIZED_SUMMARY_REASONING_EFFORT = "low"
PERSONALIZED_SUMMARY_RETRY_REASONING_EFFORT = "minimal"
PERSONALIZED_SUMMARY_MAX_ATTEMPTS = 2
EMPTY_LLM_CONTENT_ERROR = "LLM response content is empty."

IssueType = Literal["ROOT", "SUB"]
ExplanationLevel = Literal["EASY", "GENERAL"]
PerspectiveType = Literal["PERSON", "COMPANY"]

logger = logging.getLogger("ai_service.personalization.personalized_summary")


class SelectedOption(BaseModel):
    code: str | None = None
    label: str | None = None

    @field_validator("code", "label", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None


class PersonalizedIssuePayload(BaseModel):
    issue_id: str
    issue_type: IssueType = "ROOT"
    title_ko: str
    summary_ko: str | None = None
    background_ko: str | None = None

    @field_validator(
        "issue_id",
        "title_ko",
        "summary_ko",
        "background_ko",
        mode="before",
    )
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        if value is None:
            return ""
        return str(value).strip()

    @field_validator("issue_type", mode="before")
    @classmethod
    def normalize_issue_type(cls, value: str | None) -> str:
        normalized = str(value or "ROOT").strip().upper()
        return normalized or "ROOT"

    @model_validator(mode="after")
    def validate_issue(self) -> "PersonalizedIssuePayload":
        if not self.issue_id:
            raise ValueError("issue.issue_id is required.")
        if not self.title_ko:
            raise ValueError("issue.title_ko is required.")
        return self


class PersonalizedEvidenceArticle(BaseModel):
    id: str | None = None
    title: str | None = None
    content: str | None = None
    url: str | None = None
    source_name: str | None = None
    published_at: str | None = None
    language: str | None = None
    category: str | None = None
    cluster_score: float | None = None
    persona_similarity: float | None = None

    @field_validator(
        "id",
        "title",
        "content",
        "url",
        "source_name",
        "published_at",
        "language",
        "category",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None


class PersonalizedUserProfile(BaseModel):
    career_status: SelectedOption
    explanation_level: ExplanationLevel = "GENERAL"
    roles: list[SelectedOption] = Field(default_factory=list)
    industries: list[SelectedOption] = Field(default_factory=list)
    interest_topics: list[SelectedOption] = Field(default_factory=list)
    asset_topics: list[SelectedOption] = Field(default_factory=list)

    @field_validator("explanation_level", mode="before")
    @classmethod
    def normalize_explanation_level(cls, value: str | None) -> str:
        normalized = str(value or "GENERAL").strip().upper()
        return normalized or "GENERAL"


class PersonalizedCompanyProfile(BaseModel):
    company_context: str

    @field_validator("company_context", mode="before")
    @classmethod
    def normalize_company_context(cls, value: str | None) -> str:
        return str(value or "").strip()


class PersonalizedPersona(BaseModel):
    persona_id: str | None = None
    name: str | None = None
    perspective_type: PerspectiveType = "PERSON"
    explanation_level: ExplanationLevel = "GENERAL"
    person_profile: PersonalizedUserProfile | None = None
    company_profile: PersonalizedCompanyProfile | None = None

    @field_validator("persona_id", "name", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None

    @field_validator("perspective_type", "explanation_level", mode="before")
    @classmethod
    def normalize_code(cls, value: str | None) -> str:
        normalized = str(value or "").strip().upper()
        return normalized or "PERSON"

    @model_validator(mode="after")
    def validate_profile_by_type(self) -> "PersonalizedPersona":
        if self.perspective_type == "PERSON" and self.person_profile is None:
            raise ValueError("persona.person_profile is required for PERSON.")
        if self.perspective_type == "COMPANY":
            if self.company_profile is None or not self.company_profile.company_context:
                raise ValueError(
                    "persona.company_profile.company_context is required for COMPANY."
                )
        return self


class PersonalizedSummaryGeneration(BaseModel):
    language: str = "ko"
    prompt_version: str = PERSONALIZED_SUMMARY_PROMPT_VERSION
    max_chars: int = DEFAULT_MAX_CHARS

    @field_validator("language", "prompt_version", mode="before")
    @classmethod
    def normalize_text(cls, value: str | None) -> str:
        if value is None:
            return ""
        return str(value).strip()

    @field_validator("max_chars", mode="before")
    @classmethod
    def normalize_max_chars(cls, value: int | str | None) -> int:
        if value is None or value == "":
            return DEFAULT_MAX_CHARS
        return int(value)

    @model_validator(mode="after")
    def validate_generation(self) -> "PersonalizedSummaryGeneration":
        if not self.language:
            self.language = "ko"
        if not self.prompt_version:
            self.prompt_version = PERSONALIZED_SUMMARY_PROMPT_VERSION
        self.max_chars = min(max(self.max_chars, 120), 900)
        return self


class PersonalizedSummaryRequest(BaseModel):
    issue: PersonalizedIssuePayload
    user_profile: PersonalizedUserProfile | None = None
    persona: PersonalizedPersona | None = None
    evidence_articles: list[PersonalizedEvidenceArticle] = Field(default_factory=list)
    generation: PersonalizedSummaryGeneration = Field(
        default_factory=PersonalizedSummaryGeneration
    )

    @model_validator(mode="after")
    def validate_personalization_payload(self) -> "PersonalizedSummaryRequest":
        if self.persona is None and self.user_profile is None:
            raise ValueError("persona or user_profile is required.")
        return self


class PersonalizedSummaryResponse(BaseModel):
    content: str
    prompt_version: str = PERSONALIZED_SUMMARY_PROMPT_VERSION
    model: str
    source: str = FALLBACK_RULE_SOURCE
    warnings: list[str] = Field(default_factory=list)


class PersonalizedSummaryServiceError(RuntimeError):
    """Raised when personalized summary generation cannot return valid text."""


def generate_personalized_summary(
    request_payload: PersonalizedSummaryRequest,
    trace_id: str | None = None,
) -> PersonalizedSummaryResponse:
    started_at = time.perf_counter()
    if settings.llm_provider.lower() == "stub":
        result = generate_personalized_summary_stub(request_payload)
        result.warnings = [*result.warnings, "stub_provider"]
        logger.info(
            "[personalized-summary][%s] fallback_done issue_id=%s total_ms=%.1f reason=stub_provider",
            trace_id or "-",
            request_payload.issue.issue_id,
            (time.perf_counter() - started_at) * 1000,
        )
        return result

    if not settings.gms_key.strip():
        raise PersonalizedSummaryServiceError("GMS_KEY is not configured.")

    generated_content = _generate_llm_personalized_content(
        request_payload,
        trace_id=trace_id,
    )

    warnings = _inspect_generated_content(request_payload, generated_content)
    result = PersonalizedSummaryResponse(
        content=_limit_text(generated_content, request_payload.generation.max_chars),
        prompt_version=request_payload.generation.prompt_version,
        model=settings.openai_explanation_model,
        source=LLM_PERSONALIZED_SUMMARY_SOURCE,
        warnings=warnings,
    )
    logger.info(
        "[personalized-summary][%s] llm_summary_done issue_id=%s total_ms=%.1f length=%s warnings=%s",
        trace_id or "-",
        request_payload.issue.issue_id,
        (time.perf_counter() - started_at) * 1000,
        len(result.content),
        ",".join(warnings) or "-",
    )
    return result


def generate_personalized_summary_stub(
    request_payload: PersonalizedSummaryRequest,
) -> PersonalizedSummaryResponse:
    issue = request_payload.issue
    persona = _active_persona(request_payload)
    generation = request_payload.generation

    if persona and persona.perspective_type == "COMPANY":
        content = _build_company_stub_content(issue, persona)
        warnings: list[str] = ["stub_response"]
        if not issue.summary_ko:
            warnings.append("summary_missing")
        if not issue.background_ko:
            warnings.append("background_missing")
        return PersonalizedSummaryResponse(
            content=_limit_text(content, generation.max_chars),
            prompt_version=generation.prompt_version,
            model="stub",
            source=FALLBACK_RULE_SOURCE,
            warnings=warnings,
        )

    user_profile = _active_user_profile(request_payload)
    profile_phrase = _build_profile_phrase(user_profile)

    if user_profile.explanation_level == "EASY":
        content = (
            f"{profile_phrase}라면 이 이슈를 생활이나 진로 선택과 연결해 가볍게 살펴볼 만해요. "
            f"{_easy_action_phrase(user_profile)}"
        )
    else:
        content = (
            f"{profile_phrase}라면 이 이슈를 관심 분야와 직무/산업 선택에 어떤 신호가 되는지 "
            f"점검하는 관점으로 보면 좋아요. "
            f"{_general_action_phrase(user_profile, issue.background_ko)}"
        )

    warnings: list[str] = ["stub_response"]
    if not issue.summary_ko:
        warnings.append("summary_missing")
    if not issue.background_ko:
        warnings.append("background_missing")

    return PersonalizedSummaryResponse(
        content=_limit_text(content, generation.max_chars),
        prompt_version=generation.prompt_version,
        model="stub",
        source=FALLBACK_RULE_SOURCE,
        warnings=warnings,
    )


def _active_persona(
    request_payload: PersonalizedSummaryRequest,
) -> PersonalizedPersona | None:
    return request_payload.persona


def _active_user_profile(
    request_payload: PersonalizedSummaryRequest,
) -> PersonalizedUserProfile:
    if request_payload.persona and request_payload.persona.person_profile:
        return request_payload.persona.person_profile
    if request_payload.user_profile:
        return request_payload.user_profile
    raise PersonalizedSummaryServiceError("PERSON profile is missing.")


def _build_company_stub_content(
    issue: PersonalizedIssuePayload,
    persona: PersonalizedPersona,
) -> str:
    name = persona.name or "회사 관점"
    context = (
        persona.company_profile.company_context
        if persona.company_profile is not None
        else ""
    )
    issue_label = issue.title_ko or "이 이슈"
    if not _is_company_issue_relevant(issue, persona):
        return (
            f"{name} 프로필과 {issue_label}를 직접 연결할 만한 근거가 부족해요. "
            "후속 보도에서 회사명, 산업, 고객, 공급망, 규제 키워드가 함께 등장하는지 확인해 보세요."
        )
    if persona.explanation_level == "EASY":
        return (
            f"{name}에서는 {issue_label}를 비용, 고객, 규제 변화와 연결해 쉽게 확인해볼 만해요. "
            "회사 설명에 나온 민감한 키워드와 실제 사업 영향이 이어지는지 살펴보세요."
        )
    if context:
        return (
            f"{name}에서는 {issue_label}를 비용 구조, 규제 변화, 고객 수요, 공급망 리스크와 함께 점검하는 것이 좋아요. "
            "회사 설명에 포함된 민감 산업과 리스크 키워드가 실제 사업 영향으로 이어지는지 확인해 보세요."
        )
    return (
        f"{name}에서는 {issue_label}를 회사의 리스크와 기회 신호로 나눠 보는 것이 좋아요. "
        "관련 부서가 확인해야 할 비용, 규제, 고객 변화 포인트를 함께 정리해 보세요."
    )


def _request_chat_completion(
    request_payload: PersonalizedSummaryRequest,
    trace_id: str | None = None,
    *,
    attempt: int = 1,
    max_completion_tokens: int = PERSONALIZED_SUMMARY_MAX_COMPLETION_TOKENS,
    reasoning_effort: str = PERSONALIZED_SUMMARY_REASONING_EFFORT,
) -> dict[str, object]:
    payload = {
        "model": settings.openai_explanation_model,
        "reasoning_effort": reasoning_effort,
        "max_completion_tokens": max_completion_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": _personalized_summary_response_schema(),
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
        finish_reason = _first_choice_finish_reason(response_payload)
        completion_details = {}
        if isinstance(usage, dict):
            raw_completion_details = usage.get("completion_tokens_details")
            if isinstance(raw_completion_details, dict):
                completion_details = raw_completion_details

        logger.info(
            "[personalized-summary][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s reasoning_effort=%s max_completion_tokens=%s attempt=%s finish_reason=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_explanation_model,
            reasoning_effort,
            max_completion_tokens,
            attempt,
            finish_reason,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
        return response_payload
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise PersonalizedSummaryServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise PersonalizedSummaryServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise PersonalizedSummaryServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise PersonalizedSummaryServiceError(
            "LLM returned malformed JSON payload."
        ) from exc


def _generate_llm_personalized_content(
    request_payload: PersonalizedSummaryRequest,
    trace_id: str | None = None,
) -> str:
    last_empty_error: PersonalizedSummaryServiceError | None = None

    for attempt in range(1, PERSONALIZED_SUMMARY_MAX_ATTEMPTS + 1):
        is_retry = attempt > 1
        response_payload = _request_chat_completion(
            request_payload,
            trace_id=trace_id,
            attempt=attempt,
            max_completion_tokens=(
                PERSONALIZED_SUMMARY_RETRY_MAX_COMPLETION_TOKENS
                if is_retry
                else PERSONALIZED_SUMMARY_MAX_COMPLETION_TOKENS
            ),
            reasoning_effort=(
                PERSONALIZED_SUMMARY_RETRY_REASONING_EFFORT
                if is_retry
                else PERSONALIZED_SUMMARY_REASONING_EFFORT
            ),
        )

        try:
            content = _extract_message_content(response_payload)
            parsed = json.loads(_cleanup_json_text(content))
            generated_content = _cleanup_generated_text(parsed.get("content", ""))
        except PersonalizedSummaryServiceError as exc:
            if str(exc) != EMPTY_LLM_CONTENT_ERROR:
                raise
            generated_content = ""
            last_empty_error = exc
        except (json.JSONDecodeError, AttributeError) as exc:
            raise PersonalizedSummaryServiceError("Invalid LLM JSON response.") from exc

        if generated_content:
            return generated_content

        last_empty_error = PersonalizedSummaryServiceError(EMPTY_LLM_CONTENT_ERROR)
        if attempt < PERSONALIZED_SUMMARY_MAX_ATTEMPTS:
            logger.warning(
                "[personalized-summary][%s] llm_empty_content_retry issue_id=%s attempt=%s next_attempt=%s",
                trace_id or "-",
                request_payload.issue.issue_id,
                attempt,
                attempt + 1,
            )

    raise last_empty_error or PersonalizedSummaryServiceError(EMPTY_LLM_CONTENT_ERROR)


def _first_choice_finish_reason(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        return "-"
    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        return "-"
    finish_reason = first_choice.get("finish_reason")
    return str(finish_reason).strip() if finish_reason is not None else "-"


def _build_messages(
    request_payload: PersonalizedSummaryRequest,
) -> list[dict[str, str]]:
    system_prompt = """
당신은 한국어 뉴스 서비스의 개인 영향 코멘트 작성자입니다.
입력으로 제공된 이슈 제목, 요약, 배경지식, 근거 기사, 페르소나 정보만 근거로 사용하세요.
evidence_articles는 해당 페르소나 임베딩과 이슈 기사 임베딩을 비교해 가까운 순서로 정렬된 근거 기사입니다.
근거 기사가 있으면 일반 요약보다 evidence_articles의 제목과 본문을 우선 근거로 삼되, 서로 충돌하면 더 조심스럽게 표현하세요.
근거 기사와 페르소나 사이의 연결이 약하면 억지로 연결하지 말고 직접 연결할 만한 근거가 부족하다고 쓰세요.
입력에 없는 사실, 수치, 기사 출처, 원인, 전망, 투자 판단은 만들지 마세요.
사용자의 이름, 이메일, userId 같은 개인정보는 입력되지 않으며 추측하지 마세요.

출력은 JSON만 반환하세요.
content는 한국어 한 단락, 2~3문장, 280자 이내로 작성하세요.
issue.summary_ko는 이미 화면에 표시된 일반 요약입니다. content에서 일반 요약, 제목, 배경지식을 다시 설명하지 마세요.
첫 문장을 이슈 사실, 날짜, 수치, "이번 이슈는 ..." 같은 일반 뉴스 요약으로 시작하지 마세요.
content는 "이 사용자에게 어떤 의미가 있는지"와 "다음에 볼 개인화 관찰 포인트"만 작성하세요.
content는 사용자의 커리어 상태, 직무/산업 관심, 일반 관심 topic, 자산 topic 중 이슈와 가장 관련 있는 축을 1개만 골라 연결하세요. 꼭 필요할 때만 2개까지 연결하세요.
관련 축을 고를 때 evidence_articles에서 반복되거나 persona_similarity가 높은 기사에 드러난 키워드를 우선 고려하세요.
persona.perspective_type이 COMPANY이면 사용자를 개인으로 가정하지 말고, 회사 관점에서 비용, 규제, 고객 수요, 공급망, 사업 리스크 또는 기회와 연결하세요.
COMPANY 관점에서는 채용, 개인 진로, 개인 학습 포인트를 제안하지 마세요.
COMPANY 관점에서는 persona.name을 회사 관점 표시 이름으로 사용할 수 있으나, 회사의 실제 법인명으로 단정하지 마세요.
COMPANY 관점에서도 이슈와 회사 설명 사이의 직접 또는 합리적인 간접 연결이 부족하면 억지로 비용, 규제, 고객 수요, 공급망 영향으로 연결하지 마세요.
COMPANY 관점에서 관련성이 낮은 스포츠, 연예, 사건 사고, 지역 소식 등은 "직접 연결할 만한 근거가 부족하다"는 취지로 작성하고, 후속 확인 키워드만 제안하세요.
COMPANY 관점에서 주가, 개인 투자자, 신용융자, 수급 이슈는 회사의 직접 비용이나 자금조달 리스크로 단정하지 말고, 주가 변동성, 주주 구성, IR/주주 커뮤니케이션 부담 같은 간접 영향으로 표현하세요.
사용자 프로필을 "당신은 ...에 관심이 있고"처럼 그대로 나열하지 말고, "~에 관심이 있다면"처럼 자연스럽게 조건형으로 말하세요.
사용자를 직접 부를 때 "당신"이라는 표현을 쓰지 말고, "취업 준비 중이라면", "기술·개발 분야에 관심이 있다면"처럼 조건형으로 작성하세요.
선택한 관심사와 이슈가 직접 관련이 약하면, 억지로 연결하지 말고 "직접 연결은 크지 않지만"처럼 조심스럽게 말하세요.
수출, 실적, 정책 변화가 곧바로 채용 증가, 투자 성과, 개인 이익으로 이어진다고 단정하지 마세요.
EASY 설명 수준이면 쉬운 단어와 짧은 문장으로 쓰고, GENERAL이면 뉴스 서비스에 어울리는 차분한 설명으로 쓰세요.
문체는 차분한 존댓말로 통일하세요. 문장을 "-보자", "-해라", "-한다", "-할 수 있다"로 끝내지 말고, "-보세요", "-좋습니다", "-도움이 됩니다"처럼 작성하세요.
사용자가 바로 다음에 확인하면 좋은 관찰 포인트를 1개 포함하되, 기사 분석 포인트보다 개인의 관심/진로/학습/자산 관점에 가까운 포인트로 쓰세요.
content에 "개인화 관찰 포인트", "다음에 확인할 개인화 관찰 포인트", "관찰 포인트는" 같은 안내문 표현을 그대로 쓰지 말고, 자연스러운 문장으로 바로 제안하세요.
한국어 단어 내부에 불필요한 공백을 넣지 마세요. 예: "있 습니다"가 아니라 "있습니다", "역 량"이 아니라 "역량"으로 작성하세요.
content는 맞춤법과 띄어쓰기를 자연스럽게 교정한 최종 문장으로 작성하세요.
투자/자산 topic이 있어도 매수, 매도, 수익률 같은 투자 조언은 하지 마세요.
마크다운, 번호 목록, 이모지, 출처 URL은 쓰지 마세요.
""".strip()

    user_prompt = json.dumps(
        {
            "issue": request_payload.issue.model_dump(),
            "user_profile": (
                request_payload.user_profile.model_dump()
                if request_payload.user_profile is not None
                else None
            ),
            "persona": (
                request_payload.persona.model_dump()
                if request_payload.persona is not None
                else None
            ),
            "evidence_articles": [
                article.model_dump()
                for article in request_payload.evidence_articles[:5]
            ],
            "generation": request_payload.generation.model_dump(),
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _personalized_summary_response_schema() -> dict[str, object]:
    return {
        "name": "personalized_summary_response",
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "content": {
                    "type": "string",
                    "description": "Korean personalized issue summary paragraph.",
                }
            },
            "required": ["content"],
        },
        "strict": True,
    }


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise PersonalizedSummaryServiceError(
            "LLM response does not contain choices."
        )

    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise PersonalizedSummaryServiceError("LLM response choice is invalid.")

    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise PersonalizedSummaryServiceError("LLM response message is invalid.")

    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise PersonalizedSummaryServiceError(f"LLM refusal: {refusal.strip()}")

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

    raise PersonalizedSummaryServiceError("LLM response content is empty.")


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
    normalized = re.sub(r"^content\s*[:：]\s*", "", normalized)
    return normalized.strip()


def _inspect_generated_content(
    request_payload: PersonalizedSummaryRequest,
    content: str,
) -> list[str]:
    warnings: list[str] = []
    if not request_payload.issue.summary_ko:
        warnings.append("summary_missing")
    if not request_payload.issue.background_ko:
        warnings.append("background_missing")
    if content and not re.search(r"[가-힣]", content):
        warnings.append("content_not_korean")
    if len(content) > request_payload.generation.max_chars:
        warnings.append("content_too_long")
    return warnings


def _build_profile_phrase(user_profile: PersonalizedUserProfile) -> str:
    career_status = _option_label(user_profile.career_status) or "사용자"
    parts = [f"{career_status} 사용자"]

    roles = _option_labels(user_profile.roles)
    industries = _option_labels(user_profile.industries)
    interests = _option_labels(user_profile.interest_topics)
    assets = _option_labels(user_profile.asset_topics)

    if roles:
        parts.append(f"직무 관심: {roles}")
    if industries:
        parts.append(f"산업 관심: {industries}")
    if interests:
        parts.append(f"관심사: {interests}")
    if assets:
        parts.append(f"자산 관심: {assets}")

    return ", ".join(parts)


def _easy_action_phrase(user_profile: PersonalizedUserProfile) -> str:
    if user_profile.interest_topics:
        return "선택한 관심사와 이어지는 생활, 학습, 진로 변화가 있는지 가볍게 확인해 보세요."
    return "내 학습이나 진로 선택과 연결되는 키워드가 있는지 먼저 확인해 보세요."


def _general_action_phrase(
    user_profile: PersonalizedUserProfile,
    background: str | None,
) -> str:
    if user_profile.roles:
        return "관련 직무 공고, 요구 역량, 기술 키워드가 함께 늘어나는지 확인하면 커리어 판단에 도움이 돼요."
    if user_profile.asset_topics:
        return "투자나 자산 관점에서는 단기 가격 반응보다 정책 변화, 수요 변화, 리스크 요인이 이어지는지를 같이 확인하는 것이 좋아요."
    if background and background.strip():
        return "배경 흐름 중 내 관심 분야와 이어지는 키워드가 반복되는지 보면 지속적으로 볼 주제인지 판단하기 쉬워요."
    return "관심 분야와 직접 연결되는 키워드가 있는지 먼저 확인하고, 후속 이슈에서 영향 범위가 넓어지는지 살펴보는 것이 좋아요."


def _option_label(option: SelectedOption | None) -> str:
    if option is None:
        return ""
    return option.label or option.code or ""


def _option_labels(options: list[SelectedOption]) -> str:
    labels: list[str] = []
    seen: set[str] = set()
    for option in options:
        label = _option_label(option)
        key = label.lower()
        if not label or key in seen:
            continue
        seen.add(key)
        labels.append(label)
        if len(labels) >= 4:
            break
    return ", ".join(labels)


def _is_company_issue_relevant(
    issue: PersonalizedIssuePayload,
    persona: PersonalizedPersona,
) -> bool:
    issue_text = _normalize_for_matching(
        " ".join([issue.title_ko, issue.summary_ko or "", issue.background_ko or ""])
    )
    if not issue_text:
        return False
    persona_name = _normalize_for_matching(persona.name or "")
    if persona_name and persona_name in issue_text:
        return True
    context = (
        persona.company_profile.company_context
        if persona.company_profile is not None
        else ""
    )
    matched_count = 0
    for term in _company_relevance_terms(context):
        if term not in issue_text:
            continue
        if _is_strong_company_relevance_term(term):
            return True
        matched_count += 1
        if matched_count >= 2:
            return True
    return False


def _company_relevance_terms(value: str) -> list[str]:
    low_signal_terms = {
        "회사",
        "기업",
        "사업",
        "시장",
        "고객",
        "일반",
        "소비자",
        "투자자",
        "주주",
        "서비스",
        "신규",
        "확대",
        "변화",
        "경쟁",
        "리스크",
        "기회",
        "글로벌",
        "진출",
        "파트너십",
        "산업",
        "기술",
        "운영",
    }
    terms: list[str] = []
    seen: set[str] = set()
    for term in re.split(r"[^0-9a-z가-힣]+", value.lower()):
        if len(term) < 2 or term in low_signal_terms or term in seen:
            continue
        seen.add(term)
        terms.append(term)
    return terms


def _is_strong_company_relevance_term(term: str) -> bool:
    has_korean = any("가" <= char <= "힣" for char in term)
    return len(term) >= (3 if has_korean else 4)


def _normalize_for_matching(value: str) -> str:
    return re.sub(r"\s+", "", str(value or "").lower())


def _limit_text(value: str, max_chars: int) -> str:
    normalized = re.sub(r"\s+", " ", str(value or "")).strip()
    if len(normalized) <= max_chars:
        return normalized

    clipped = normalized[:max_chars].rstrip()
    return clipped.rstrip(" ,.;:") + "..."
