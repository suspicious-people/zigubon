from __future__ import annotations

import json
import logging
import re
import time
from urllib.parse import urlparse
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings

logger = logging.getLogger("ai_service.personas.company_context_draft")

SOURCE_NAME = "brave-search-company-context-v1"
SOURCE_TYPE_OFFICIAL = "OFFICIAL"
SOURCE_TYPE_IR = "IR"
SOURCE_TYPE_NEWS = "NEWS"
SOURCE_TYPE_DOCUMENT = "DOCUMENT"
SOURCE_TYPE_GENERAL = "GENERAL"

NEWS_DOMAIN_HINTS = (
    "news",
    "reuters.com",
    "bloomberg.com",
    "wsj.com",
    "ft.com",
    "apnews.com",
    "yna.co.kr",
    "chosun.com",
    "joongang.co.kr",
    "donga.com",
    "mk.co.kr",
    "hankyung.com",
    "businesspost.co.kr",
)
IR_HINTS = (
    "ir",
    "investor",
    "annual report",
    "사업보고서",
    "분기보고서",
    "반기보고서",
    "공시",
    "dart",
)
OFFICIAL_HINTS = ("공식", "회사소개", "about", "official", "corporate", "overview")
DOCUMENT_HINTS = ("wikipedia", "namu.wiki", "crunchbase", "pitchbook", "linkedin")
CORPORATE_CONTEXT_HINTS = (
    "회사소개",
    "회사 정보",
    "기업",
    "사업영역",
    "사업 영역",
    "사업부",
    "사업보고서",
    "분기보고서",
    "반기보고서",
    "투자정보",
    "ir",
    "investor",
    "annual report",
    "sustainability",
    "corporate",
    "about us",
    "company info",
    "business area",
    "semiconductor",
)
CONSUMER_NOISE_HINTS = (
    "서비스센터",
    "고객지원",
    "고객 지원",
    "채용",
    "careers",
    "jobs",
    "support",
    "shop",
    "store",
    "manual",
    "download",
    "제품",
    "갤럭시",
    "galaxy",
    "tv",
    "냉장고",
    "이벤트",
    "쿠폰",
    "멤버스",
    "members",
    "community",
)
RELATED_COMPANY_SUFFIXES = (
    "서비스",
    "판매",
    "생명",
    "화재",
    "물산",
    "sds",
    "전기",
    "디스플레이",
    "중공업",
    "엔지니어링",
    "카드",
    "증권",
    "로지텍",
    "모빌리티",
    "페이",
    "뱅크",
    "게임즈",
    "엔터테인먼트",
)


class CompanyContextDraftRequest(BaseModel):
    companyName: str
    keywordCatalog: list["CompanyKeywordOption"] = Field(default_factory=list)

    @field_validator("companyName", mode="before")
    @classmethod
    def normalize_company_name(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("companyName is required")
        normalized = _normalize_space(value)
        if not normalized:
            raise ValueError("companyName is required")
        if len(normalized) > 120:
            raise ValueError("companyName must be 120 characters or less")
        return normalized


class CompanyKeywordOption(BaseModel):
    category: str
    code: str
    label: str


class CompanyExtractedContext(BaseModel):
    industries: list[str] = Field(default_factory=list)
    businessModel: list[str] = Field(default_factory=list)
    customers: list[str] = Field(default_factory=list)
    sensitiveIssues: list[str] = Field(default_factory=list)
    businessRisks: list[str] = Field(default_factory=list)
    opportunities: list[str] = Field(default_factory=list)


class CompanyContextSource(BaseModel):
    title: str
    url: str | None = None
    sourceType: str = SOURCE_TYPE_GENERAL


class CompanyContextDraftResponse(BaseModel):
    companyName: str
    suggestedPersonaName: str
    companyContext: str
    extractedContext: CompanyExtractedContext = Field(
        default_factory=CompanyExtractedContext
    )
    sources: list[CompanyContextSource] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class CompanySearchResult(BaseModel):
    title: str
    url: str
    description: str | None = None
    sourceName: str | None = None
    sourceType: str = SOURCE_TYPE_GENERAL
    score: int = 0


class CompanyContextDraftServiceError(RuntimeError):
    """Raised when company context draft generation cannot use an upstream."""


def generate_company_context_draft(
    request_payload: CompanyContextDraftRequest,
    trace_id: str | None = None,
) -> CompanyContextDraftResponse:
    started_at = time.perf_counter()
    warnings: list[str] = []
    company_name = request_payload.companyName
    queries = _build_search_queries(company_name)
    search_results: list[CompanySearchResult] = []

    if not settings.brave_search_api_key.strip():
        warnings.append("BRAVE_SEARCH_API_KEY가 설정되지 않아 검색 기반 근거를 확인하지 못했습니다.")
    else:
        for query in queries:
            try:
                search_results.extend(_search_brave(query, company_name, trace_id=trace_id))
            except CompanyContextDraftServiceError as exc:
                logger.warning(
                    "[personas][company-context-draft][%s] brave_search_failed query=%s detail=%s",
                    trace_id or "-",
                    query,
                    str(exc),
                )
                warnings.append("Brave Search 호출에 실패해 일부 검색 결과를 사용할 수 없습니다.")
                break

    ranked_results = _rank_and_dedupe_results(company_name, search_results)
    if len(ranked_results) < 2:
        warnings.append("검색 결과가 부족할 수 있어 사용자의 검토와 보완이 필요합니다.")

    if ranked_results:
        try:
            response = _summarize_with_llm(
                company_name,
                ranked_results,
                request_payload.keywordCatalog,
                trace_id=trace_id,
            )
            response.warnings = _dedupe_texts([*response.warnings, *warnings])
            logger.info(
                "[personas][company-context-draft][%s] draft_done total_ms=%.1f company=%s sources=%s warnings=%s",
                trace_id or "-",
                (time.perf_counter() - started_at) * 1000,
                company_name,
                len(response.sources),
                len(response.warnings),
            )
            return response
        except CompanyContextDraftServiceError as exc:
            logger.warning(
                "[personas][company-context-draft][%s] llm_draft_failed detail=%s",
                trace_id or "-",
                str(exc),
            )
            warnings.append("LLM 초안 생성에 실패해 검색 결과 기반 기본 초안을 반환합니다.")
            return _build_heuristic_response(company_name, ranked_results, warnings)

    return _build_fallback_response(company_name, warnings)


def _build_search_queries(company_name: str) -> list[str]:
    company = _cleanup_query_text(company_name)
    aliases = [alias for alias in _company_aliases(company_name) if alias != company.lower()]
    alias_query = " ".join(_quote_query_term(alias) for alias in aliases[:4])
    quoted_company = _quote_query_term(company)
    return _dedupe_texts(
        [
            f'{quoted_company} 회사 소개 사업 고객 리스크',
            f'{quoted_company} 공식 홈페이지 회사소개 사업영역',
            f'{quoted_company} IR 사업보고서 annual report investor relations',
            f'{quoted_company} business model customers risks opportunities',
            f'{quoted_company} {alias_query}'.strip(),
            company,
        ]
    )


def _search_brave(
    query: str,
    company_name: str,
    trace_id: str | None = None,
) -> list[CompanySearchResult]:
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.brave_search_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.get(
                settings.brave_search_url,
                params={
                    "q": query,
                    "count": max(1, min(settings.company_context_draft_max_results, 10)),
                    "search_lang": "ko",
                    "country": "KR",
                    "safesearch": "moderate",
                    "text_decorations": "false",
                },
                headers={
                    "Accept": "application/json",
                    "X-Subscription-Token": settings.brave_search_api_key,
                },
            )
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:300] if exc.response is not None else str(exc)
        raise CompanyContextDraftServiceError(
            f"Brave Search HTTP error: {exc.response.status_code} {detail}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise CompanyContextDraftServiceError("Brave Search read timeout.") from exc
    except httpx.RequestError as exc:
        raise CompanyContextDraftServiceError(
            f"Brave Search connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise CompanyContextDraftServiceError(
            "Brave Search returned malformed JSON payload."
        ) from exc

    raw_results = payload.get("web", {}).get("results", [])
    if not isinstance(raw_results, list):
        raw_results = []

    results: list[CompanySearchResult] = []
    for item in raw_results:
        if not isinstance(item, dict):
            continue
        title = _cleanup_text(str(item.get("title") or ""))
        url = str(item.get("url") or "").strip()
        description = _cleanup_text(str(item.get("description") or "")) or None
        if not title or not url:
            continue
        source_type = _classify_source(company_name, title, url, description)
        results.append(
            CompanySearchResult(
                title=title,
                url=url,
                description=description,
                sourceName=_extract_source_name(url),
                sourceType=source_type,
                score=_source_score(source_type),
            )
        )

    logger.info(
        "[personas][company-context-draft][%s] brave_search_done elapsed_ms=%.1f query=%s results=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        query,
        len(results),
    )
    return results


def _rank_and_dedupe_results(
    company_name: str,
    results: list[CompanySearchResult],
) -> list[CompanySearchResult]:
    seen_urls: set[str] = set()
    deduped: list[CompanySearchResult] = []
    trusted_domains = _infer_trusted_domains(company_name, results)
    for result in results:
        url_key = result.url.lower().rstrip("/")
        if url_key in seen_urls:
            continue
        seen_urls.add(url_key)
        haystack = " ".join(
            part for part in [result.title, result.description, result.sourceName, result.url] if part
        )
        parsed_domain = urlparse(result.url).netloc.lower()
        is_trusted_domain = _normalize_domain(parsed_domain) in trusted_domains
        if not _has_company_signal(company_name, haystack) and not is_trusted_domain:
            continue
        relevance_score = _company_result_relevance_score(
            company_name,
            result,
            is_trusted_domain=is_trusted_domain,
        )
        if relevance_score is None:
            continue
        deduped.append(
            result.model_copy(update={"score": result.score + 8 + relevance_score})
        )

    return sorted(
        deduped,
        key=lambda item: (item.score, bool(item.description), item.title),
        reverse=True,
    )[: settings.company_context_draft_max_results]


def _summarize_with_llm(
    company_name: str,
    search_results: list[CompanySearchResult],
    keyword_catalog: list[CompanyKeywordOption],
    trace_id: str | None = None,
) -> CompanyContextDraftResponse:
    if settings.llm_provider.lower() == "stub":
        raise CompanyContextDraftServiceError("LLM provider is set to stub.")
    if not settings.gms_key.strip():
        raise CompanyContextDraftServiceError("GMS_KEY is not configured.")

    payload = {
        "model": settings.openai_company_context_draft_model,
        "reasoning_effort": settings.openai_company_context_draft_reasoning_effort,
        "max_completion_tokens": settings.openai_company_context_draft_max_completion_tokens,
        "messages": _build_messages(company_name, search_results, keyword_catalog),
        "response_format": {
            "type": "json_schema",
            "json_schema": _draft_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_company_context_draft_timeout_seconds,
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
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise CompanyContextDraftServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise CompanyContextDraftServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise CompanyContextDraftServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise CompanyContextDraftServiceError("LLM returned malformed JSON payload.") from exc

    content = _extract_message_content(response_payload)
    try:
        parsed = json.loads(content)
        draft = CompanyContextDraftResponse.model_validate(parsed)
    except (json.JSONDecodeError, ValueError) as exc:
        raise CompanyContextDraftServiceError("LLM returned invalid draft JSON.") from exc

    draft.companyName = company_name
    draft.suggestedPersonaName = draft.suggestedPersonaName or f"{company_name} 관점"
    draft.sources = _to_response_sources(search_results)
    if not draft.companyContext.strip():
        raise CompanyContextDraftServiceError("LLM draft companyContext is empty.")

    logger.info(
        "[personas][company-context-draft][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s effort=%s",
        trace_id or "-",
        response.status_code,
        (time.perf_counter() - started_at) * 1000,
        settings.openai_company_context_draft_model,
        settings.openai_company_context_draft_reasoning_effort,
    )
    return draft


def _build_messages(
    company_name: str,
    search_results: list[CompanySearchResult],
    keyword_catalog: list[CompanyKeywordOption],
) -> list[dict[str, str]]:
    system_prompt = """
You generate Korean draft context for a company-perspective persona.

Rules:
- Use only the provided Brave Search titles/snippets. Do not invent unsupported facts.
- Return JSON only matching the schema.
- companyContext must be a concise Korean paragraph for a business persona, covering business area, customers, sensitive issues, risks, and opportunities when supported.
- extractedContext arrays must use only Korean label values from keywordCatalog. Use label, never code. Do not create new keyword labels.
- If evidence is thin, keep fields conservative and include a warning.
- Do not say the draft is saved. It is only for user review.
""".strip()
    user_prompt = json.dumps(
        {
            "companyName": company_name,
            "searchResults": [
                {
                    "title": result.title,
                    "url": result.url,
                    "sourceName": result.sourceName,
                    "sourceType": result.sourceType,
                    "description": _limit_text(result.description, 500),
                }
                for result in search_results
            ],
            "keywordCatalog": [
                {
                    "category": option.category,
                    "code": option.code,
                    "label": option.label,
                }
                for option in keyword_catalog
            ],
            "keywordFieldMapping": {
                "industries": "INDUSTRY",
                "businessModel": "BUSINESS_MODEL",
                "customers": "CUSTOMER",
                "sensitiveIssues": "SENSITIVE_ISSUE",
                "businessRisks": "RISK",
                "opportunities": "OPPORTUNITY",
            },
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _draft_response_schema() -> dict[str, object]:
    array_schema = {
        "type": "array",
        "items": {"type": "string", "minLength": 1, "maxLength": 80},
        "maxItems": 8,
    }
    return {
        "name": "company_context_draft",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "companyName": {"type": "string"},
                "suggestedPersonaName": {"type": "string"},
                "companyContext": {"type": "string"},
                "extractedContext": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "industries": array_schema,
                        "businessModel": array_schema,
                        "customers": array_schema,
                        "sensitiveIssues": array_schema,
                        "businessRisks": array_schema,
                        "opportunities": array_schema,
                    },
                    "required": [
                        "industries",
                        "businessModel",
                        "customers",
                        "sensitiveIssues",
                        "businessRisks",
                        "opportunities",
                    ],
                },
                "sources": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "properties": {
                            "title": {"type": "string"},
                            "url": {"type": ["string", "null"]},
                            "sourceType": {"type": "string"},
                        },
                        "required": ["title", "url", "sourceType"],
                    },
                },
                "warnings": {"type": "array", "items": {"type": "string"}},
            },
            "required": [
                "companyName",
                "suggestedPersonaName",
                "companyContext",
                "extractedContext",
                "sources",
                "warnings",
            ],
        },
    }


def _build_heuristic_response(
    company_name: str,
    search_results: list[CompanySearchResult],
    warnings: list[str],
) -> CompanyContextDraftResponse:
    context = _extract_heuristic_context(search_results)
    evidence_hint = _summarize_evidence_hint(search_results)
    company_context = (
        f"{company_name}는 공개 검색 결과에서 {evidence_hint}와 관련된 기업으로 확인됩니다. "
        "기업 관점 페르소나에서는 주요 사업 영역, 고객군, 규제 및 평판 이슈, 시장 변화, "
        "기술 경쟁과 성장 기회를 사용자가 추가 검토해 보완하는 것이 좋습니다."
    )
    return CompanyContextDraftResponse(
        companyName=company_name,
        suggestedPersonaName=f"{company_name} 관점",
        companyContext=company_context,
        extractedContext=context,
        sources=_to_response_sources(search_results),
        warnings=_dedupe_texts(warnings),
    )


def _build_fallback_response(
    company_name: str,
    warnings: list[str],
) -> CompanyContextDraftResponse:
    fallback_warning = "검색 기반 근거가 부족해 사용자가 직접 수정해야 하는 기본 초안을 반환합니다."
    return CompanyContextDraftResponse(
        companyName=company_name,
        suggestedPersonaName=f"{company_name} 관점",
        companyContext=(
            f"{company_name}에 대한 공개 정보를 충분히 확인하지 못했습니다. "
            "회사의 사업 영역, 주요 고객, 민감 이슈, 사업 리스크와 기회 요소를 직접 검토해 보완해 주세요."
        ),
        extractedContext=CompanyExtractedContext(),
        sources=[],
        warnings=_dedupe_texts([*warnings, fallback_warning]),
    )


def _extract_heuristic_context(
    search_results: list[CompanySearchResult],
) -> CompanyExtractedContext:
    text = " ".join(
        part
        for result in search_results
        for part in [result.title, result.description]
        if part
    ).lower()
    return CompanyExtractedContext(
        industries=_keyword_labels(
            text,
            {
                "IT/소프트웨어": ("it", "software", "소프트웨어", "app", "앱"),
                "플랫폼": ("platform", "플랫폼"),
                "AI/데이터": ("ai", "인공지능", "data", "데이터"),
                "콘텐츠/미디어": ("content", "콘텐츠", "media", "엔터"),
                "게임": ("game", "gaming", "게임", "게임즈", "모바일게임"),
                "금융": ("finance", "bank", "payment", "금융", "결제"),
                "커머스/유통": ("commerce", "retail", "커머스", "쇼핑"),
                "제조": ("manufacturing", "factory", "semiconductor", "제조", "반도체"),
            },
        ),
        businessModel=_keyword_labels(
            text,
            {
                "플랫폼 운영": ("service", "서비스", "platform", "플랫폼"),
                "B2B 서비스": ("enterprise", "b2b", "기업 고객"),
                "B2C 서비스": ("consumer", "b2c", "구독", "광고"),
                "커머스/판매": ("commerce", "커머스", "판매"),
                "데이터 서비스": ("data", "데이터"),
                "소프트웨어 개발": ("software", "소프트웨어", "개발"),
                "게임 개발/퍼블리싱": ("game", "게임 개발", "퍼블리싱", "개발사"),
                "라이브 서비스 운영": ("라이브 서비스", "게임 운영", "업데이트"),
                "콘텐츠 IP/라이선싱": ("ip", "라이선스", "라이선싱", "캐릭터"),
            },
        ),
        customers=_keyword_labels(
            text,
            {
                "일반 사용자": ("user", "consumer", "사용자", "소비자"),
                "기업 고객": ("enterprise", "b2b", "기업"),
                "광고주": ("advertiser", "광고주"),
                "투자자/주주": ("investor", "shareholder", "투자자", "주주"),
                "게이머/플레이어": ("gamer", "player", "게이머", "플레이어", "유저"),
                "크리에이터/스트리머": ("creator", "streamer", "크리에이터", "스트리머"),
            },
        ),
        sensitiveIssues=_keyword_labels(
            text,
            {
                "규제 준수": ("regulation", "규제", "공정위", "금감원"),
                "개인정보 보호": ("privacy", "개인정보", "data"),
                "AI 경쟁": ("ai", "인공지능"),
                "정보보안": ("security", "보안", "해킹"),
                "확률형 아이템/게임 규제": ("확률형", "아이템", "게임 규제", "과금"),
                "게임 심의/연령등급": ("심의", "연령등급", "등급분류"),
            },
        ),
        businessRisks=_dedupe_texts(
            [
                "규제 강화",
                "시장 경쟁 심화",
                *_keyword_labels(
                    text,
                    {
                        "라이브 서비스 장애 리스크": (
                            "서버 장애",
                            "게임 서버",
                            "접속 장애",
                            "점검",
                        ),
                        "게임 규제 리스크": ("게임 규제", "확률형", "심의", "연령등급"),
                        "IP/평판 리스크": ("ip", "평판", "불매", "커뮤니티", "논란"),
                    },
                ),
            ]
        ),
        opportunities=_dedupe_texts(
            [
                "신규 서비스 확대",
                "글로벌 진출",
                *_keyword_labels(
                    text,
                    {
                        "신작 출시": ("신작", "게임 출시", "게임 런칭", "얼리 액세스"),
                        "라이브 서비스 성장": ("라이브 서비스", "업데이트", "시즌"),
                        "IP 확장": ("ip", "프랜차이즈", "세계관", "라이선싱"),
                        "e스포츠/커뮤니티 성장": (
                            "e스포츠",
                            "이스포츠",
                            "커뮤니티",
                            "팬덤",
                        ),
                    },
                ),
            ]
        ),
    )


def _keyword_labels(text: str, mapping: dict[str, tuple[str, ...]]) -> list[str]:
    labels = [
        label
        for label, keywords in mapping.items()
        if any(keyword.lower() in text for keyword in keywords)
    ]
    return labels[:6]


def _summarize_evidence_hint(search_results: list[CompanySearchResult]) -> str:
    labels = [result.sourceType for result in search_results[:4]]
    if SOURCE_TYPE_OFFICIAL in labels:
        return "공식 소개와 사업 정보"
    if SOURCE_TYPE_IR in labels:
        return "IR 또는 사업보고서 자료"
    if SOURCE_TYPE_NEWS in labels:
        return "뉴스 보도"
    return "일반 소개 자료"


def _to_response_sources(
    search_results: list[CompanySearchResult],
) -> list[CompanyContextSource]:
    return [
        CompanyContextSource(
            title=result.title,
            url=result.url,
            sourceType=result.sourceType,
        )
        for result in search_results[: settings.company_context_draft_max_results]
    ]


def _classify_source(
    company_name: str,
    title: str,
    url: str,
    description: str | None = None,
) -> str:
    parsed = urlparse(url)
    domain = parsed.netloc.lower()
    path = parsed.path.lower()
    haystack = " ".join([title, url, description or ""]).lower()
    has_company_signal = _has_company_signal(company_name, haystack)

    if has_company_signal and any(hint in haystack for hint in IR_HINTS):
        return SOURCE_TYPE_IR
    if any(hint in domain for hint in NEWS_DOMAIN_HINTS):
        return SOURCE_TYPE_NEWS
    if any(hint in domain or hint in haystack for hint in DOCUMENT_HINTS):
        return SOURCE_TYPE_DOCUMENT
    if (
        (
            has_company_signal
            and any(hint in haystack for hint in OFFICIAL_HINTS)
        )
        or _company_domain_match(company_name, domain)
    ) and not path.startswith(("/news", "/article")):
        return SOURCE_TYPE_OFFICIAL
    return SOURCE_TYPE_GENERAL


def _company_result_relevance_score(
    company_name: str,
    result: CompanySearchResult,
    is_trusted_domain: bool = False,
) -> int | None:
    haystack = " ".join(
        part
        for part in [result.title, result.description, result.sourceName, result.url]
        if part
    ).lower()
    domain = urlparse(result.url).netloc.lower()
    has_corporate_context = any(hint in haystack for hint in CORPORATE_CONTEXT_HINTS)
    has_noise_context = any(hint in haystack for hint in CONSUMER_NOISE_HINTS)
    has_company_signal = _has_company_signal(company_name, haystack)

    if _looks_like_related_company(company_name, haystack):
        return None
    if is_trusted_domain and not has_company_signal and not has_corporate_context:
        return None
    if has_noise_context and not has_corporate_context:
        return None

    score = 0
    if has_corporate_context:
        score += 12
    if _company_domain_match(company_name, domain):
        score += 6
    if result.sourceType in (SOURCE_TYPE_OFFICIAL, SOURCE_TYPE_IR):
        score += 4
    if is_trusted_domain:
        score += 4
    if has_noise_context:
        score -= 8
    return score


def _infer_trusted_domains(
    company_name: str,
    results: list[CompanySearchResult],
) -> set[str]:
    domains: set[str] = set()
    for result in results:
        haystack = " ".join(
            part
            for part in [result.title, result.description, result.sourceName, result.url]
            if part
        ).lower()
        if not _has_company_signal(company_name, haystack):
            continue
        if _looks_like_related_company(company_name, haystack):
            continue
        if result.sourceType not in (SOURCE_TYPE_OFFICIAL, SOURCE_TYPE_IR):
            continue
        if not any(hint in haystack for hint in CORPORATE_CONTEXT_HINTS):
            continue
        domain = _normalize_domain(urlparse(result.url).netloc)
        if domain:
            domains.add(domain)
    return domains


def _source_score(source_type: str) -> int:
    return {
        SOURCE_TYPE_OFFICIAL: 50,
        SOURCE_TYPE_IR: 40,
        SOURCE_TYPE_NEWS: 30,
        SOURCE_TYPE_DOCUMENT: 20,
        SOURCE_TYPE_GENERAL: 10,
    }.get(source_type, 0)


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise CompanyContextDraftServiceError("LLM response does not contain choices.")
    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise CompanyContextDraftServiceError("LLM response choice is invalid.")
    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise CompanyContextDraftServiceError("LLM response message is invalid.")
    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise CompanyContextDraftServiceError(f"LLM refusal: {refusal.strip()}")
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
    raise CompanyContextDraftServiceError("LLM response content is empty.")


def _extract_source_name(url: str) -> str | None:
    parsed = urlparse(url)
    return parsed.netloc.lower() or None


def _company_tokens(company_name: str) -> list[str]:
    tokens = re.split(r"[^0-9A-Za-z가-힣]+", company_name)
    return [token for token in tokens if len(token) >= 2]


def _company_aliases(company_name: str) -> list[str]:
    normalized = _normalize_space(company_name)
    aliases = [normalized, normalized.replace(" ", "")]
    aliases.extend(_split_alpha_hangul_aliases(normalized))
    return _dedupe_texts([alias.lower() for alias in aliases if len(alias.strip()) >= 2])


def _has_company_signal(company_name: str, value: str) -> bool:
    if not value:
        return False
    lowered = value.lower()
    compact = re.sub(r"\s+", "", lowered)
    for alias in _company_aliases(company_name):
        if len(alias) < 3 and not re.search(r"[가-힣]", alias):
            continue
        if _contains_alias_with_boundary(lowered, alias):
            return True
        if " " in alias and _contains_alias_with_boundary(
            compact,
            alias.replace(" ", ""),
        ):
            return True
    return False


def _company_domain_match(company_name: str, domain: str) -> bool:
    compact_domain = domain.lower().replace("-", "").replace(".", "")
    for alias in _company_aliases(company_name):
        compact_alias = re.sub(r"[^0-9a-z가-힣]+", "", alias.lower())
        if len(compact_alias) >= 4 and compact_alias in compact_domain:
            return True
    return False


def _contains_alias_with_boundary(value: str, alias: str) -> bool:
    normalized_alias = re.escape(alias.lower())
    for match in re.finditer(normalized_alias, value):
        before = value[match.start() - 1] if match.start() > 0 else ""
        after = value[match.end()] if match.end() < len(value) else ""
        if _is_word_char(before):
            continue
        if not _is_word_char(after) or after in "은는이가을를의와과도만에로":
            return True
    return False


def _looks_like_related_company(company_name: str, value: str) -> bool:
    compact_value = re.sub(r"\s+", "", value.lower())
    for alias in _company_aliases(company_name):
        compact_alias = re.sub(r"[^0-9a-z가-힣]+", "", alias.lower())
        if not re.search(r"[가-힣]", compact_alias) or len(compact_alias) < 3:
            continue
        for suffix in RELATED_COMPANY_SUFFIXES:
            if compact_alias + suffix in compact_value:
                return True
    return False


def _is_word_char(value: str) -> bool:
    return bool(value and re.match(r"[0-9a-z가-힣]", value))


def _split_alpha_hangul_aliases(company_name: str) -> list[str]:
    spaced = re.sub(r"(?<=[A-Za-z])(?=[가-힣])|(?<=[가-힣])(?=[A-Za-z])", " ", company_name)
    if spaced == company_name:
        return []
    return [spaced, spaced.replace(" ", "")]


def _normalize_domain(domain: str) -> str:
    return domain.lower().removeprefix("www.").strip()


def _dedupe_texts(values: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        normalized = _normalize_space(value)
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        result.append(normalized)
    return result


def _cleanup_query_text(value: str) -> str:
    return _normalize_space(re.sub(r"[\"'“”‘’]+", " ", value))


def _quote_query_term(value: str) -> str:
    cleaned = _cleanup_query_text(value)
    if not cleaned:
        return cleaned
    return f'"{cleaned}"'


def _cleanup_text(value: str) -> str:
    without_tags = re.sub(r"<[^>]+>", " ", value)
    return _normalize_space(without_tags)


def _normalize_space(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def _limit_text(value: str | None, max_length: int) -> str | None:
    if not value:
        return None
    normalized = _normalize_space(value)
    if len(normalized) <= max_length:
        return normalized
    return normalized[:max_length].rstrip() + "..."
