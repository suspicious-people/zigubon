from __future__ import annotations

from dataclasses import dataclass
import json
import logging
import re
import time
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings
from app.summarization.translator import TitleTranslationItem, translate_titles_to_ko

logger = logging.getLogger("ai_service.chatbot.issue_country_perspective")

SOURCE_NAME = "brave-search-country-perspective-v6"
BRAVE_SEARCH_RECENT_FRESHNESS = "py"

COUNTRY_PERSPECTIVE_TERMS: dict[str, list[str]] = {
    "KOR": ["대한민국", "한국", "South Korea", "Korea", "Korean", "Seoul"],
    "USA": ["미국", "United States", "U.S.", "US", "USA", "American", "Americans"],
    "JPN": ["일본", "日本", "Japan", "Japanese", "Tokyo"],
    "SAU": ["사우디", "사우디아라비아", "Saudi Arabia", "Saudi", "Riyadh"],
    "CHN": ["중국", "中国", "China", "Chinese", "Beijing"],
    "PRK": ["북한", "North Korea", "DPRK", "Pyongyang"],
    "RUS": ["러시아", "Россия", "Russia", "Russian", "Moscow"],
    "IRN": ["이란", "ایران", "Iran", "Iranian", "Tehran"],
    "ISR": ["이스라엘", "ישראל", "Israel", "Israeli"],
    "TWN": ["대만", "台灣", "台湾", "Taiwan", "Taiwanese", "Taipei"],
    "NLD": ["네덜란드", "Nederland", "Netherlands", "Dutch"],
    "DEU": ["독일", "Deutschland", "Germany", "German"],
    "FRA": ["프랑스", "France", "French", "Paris"],
    "GBR": ["영국", "United Kingdom", "UK", "Britain", "British", "London"],
    "IND": ["인도", "भारत", "India", "Indian", "New Delhi"],
    "VNM": ["베트남", "Việt Nam", "Vietnam", "Vietnamese", "Hanoi"],
    "ARG": ["아르헨티나", "Argentina", "Argentine", "Buenos Aires"],
    "AUS": ["호주", "Australia", "Australian", "Canberra", "Sydney"],
    "AUT": ["오스트리아", "Austria", "Austrian", "Vienna"],
    "BEL": ["벨기에", "Belgium", "Belgian", "Brussels"],
    "BRA": ["브라질", "Brazil", "Brazilian", "Brasilia"],
    "CAN": ["캐나다", "Canada", "Canadian", "Ottawa"],
    "CHL": ["칠레", "Chile", "Chilean", "Santiago"],
    "DNK": ["덴마크", "Denmark", "Danish", "Copenhagen"],
    "FIN": ["핀란드", "Finland", "Finnish", "Helsinki"],
    "GRC": ["그리스", "Greece", "Greek", "Athens"],
    "HKG": ["홍콩", "Hong Kong", "Hongkonger"],
    "IDN": ["인도네시아", "Indonesia", "Indonesian", "Jakarta"],
    "ITA": ["이탈리아", "Italy", "Italian", "Rome"],
    "MYS": ["말레이시아", "Malaysia", "Malaysian", "Kuala Lumpur"],
    "MEX": ["멕시코", "Mexico", "Mexican", "Mexico City"],
    "NZL": ["뉴질랜드", "New Zealand", "New Zealander", "Wellington"],
    "NOR": ["노르웨이", "Norway", "Norwegian", "Oslo"],
    "POL": ["폴란드", "Poland", "Polish", "Warsaw"],
    "PRT": ["포르투갈", "Portugal", "Portuguese", "Lisbon"],
    "PHL": ["필리핀", "Philippines", "Philippine", "Filipino", "Manila"],
    "SGP": ["싱가포르", "Singapore", "Singaporean"],
    "ZAF": ["남아프리카공화국", "남아공", "South Africa", "South African", "Pretoria"],
    "ESP": ["스페인", "Spain", "Spanish", "Madrid"],
    "SWE": ["스웨덴", "Sweden", "Swedish", "Stockholm"],
    "CHE": ["스위스", "Switzerland", "Swiss", "Bern", "Geneva"],
    "TUR": ["튀르키예", "터키", "Turkey", "Turkish", "Ankara"],
    "MMR": ["미얀마", "Myanmar", "Burmese", "Naypyidaw", "Yangon"],
    "VUT": ["바누아투", "Vanuatu", "Ni-Vanuatu", "Port Vila"],
    "BHS": ["바하마", "Bahamas", "Bahamian", "Nassau"],
}

COUNTRY_RESULT_DOMAIN_HINTS: dict[str, list[str]] = {
    "KOR": [".kr"],
    "JPN": [".jp"],
    "SAU": [".sa"],
    "CHN": [".cn"],
    "TWN": [".tw"],
    "RUS": [".ru"],
    "IRN": [".ir"],
    "ISR": [".il"],
    "NLD": [".nl"],
    "DEU": [".de"],
    "FRA": [".fr"],
    "GBR": [".uk"],
    "IND": [".in"],
    "VNM": [".vn"],
    "ARG": [".ar"],
    "AUS": [".au"],
    "AUT": [".at"],
    "BEL": [".be"],
    "BRA": [".br"],
    "CAN": [".ca"],
    "CHL": [".cl"],
    "DNK": [".dk"],
    "FIN": [".fi"],
    "GRC": [".gr"],
    "HKG": [".hk"],
    "IDN": [".id"],
    "ITA": [".it"],
    "MYS": [".my"],
    "MEX": [".mx"],
    "NZL": [".nz"],
    "NOR": [".no"],
    "POL": [".pl"],
    "PRT": [".pt"],
    "PHL": [".ph"],
    "SGP": [".sg"],
    "ZAF": [".za"],
    "ESP": [".es"],
    "SWE": [".se"],
    "CHE": [".ch"],
    "TUR": [".tr"],
    "MMR": [".mm"],
    "VUT": [".vu"],
    "BHS": [".bs"],
}

BRAVE_SEARCH_SUPPORTED_COUNTRIES = {
    "AR",
    "AU",
    "AT",
    "BE",
    "BR",
    "CA",
    "CL",
    "CN",
    "DK",
    "FI",
    "FR",
    "DE",
    "GR",
    "HK",
    "IN",
    "ID",
    "IT",
    "JP",
    "KR",
    "MY",
    "MX",
    "NL",
    "NZ",
    "NO",
    "PL",
    "PT",
    "PH",
    "RU",
    "SA",
    "SG",
    "ZA",
    "ES",
    "SE",
    "CH",
    "TW",
    "TR",
    "GB",
    "US",
}

BRAVE_SEARCH_SUPPORTED_LANGUAGES = {
    "ar",
    "eu",
    "bn",
    "bg",
    "ca",
    "zh-hans",
    "zh-hant",
    "hr",
    "cs",
    "da",
    "nl",
    "en",
    "en-gb",
    "et",
    "fi",
    "fr",
    "gl",
    "de",
    "gu",
    "he",
    "hi",
    "hu",
    "is",
    "it",
    "jp",
    "kn",
    "ko",
    "lv",
    "lt",
    "ms",
    "ml",
    "mr",
    "nb",
    "pl",
    "pt-br",
    "pt-pt",
    "pa",
    "ro",
    "ru",
    "sr",
    "sk",
    "sl",
    "es",
    "sv",
    "ta",
    "te",
    "th",
    "tr",
    "uk",
    "vi",
}

BRAVE_SEARCH_LANGUAGE_NAMES: dict[str, str] = {
    "ar": "Arabic",
    "da": "Danish",
    "de": "German",
    "en": "English",
    "en-gb": "English",
    "es": "Spanish",
    "fi": "Finnish",
    "fr": "French",
    "he": "Hebrew",
    "it": "Italian",
    "jp": "Japanese",
    "ko": "Korean",
    "ms": "Malay",
    "nb": "Norwegian",
    "nl": "Dutch",
    "pl": "Polish",
    "pt-br": "Portuguese",
    "pt-pt": "Portuguese",
    "ru": "Russian",
    "sv": "Swedish",
    "tr": "Turkish",
    "vi": "Vietnamese",
    "zh-hans": "Simplified Chinese",
    "zh-hant": "Traditional Chinese",
}


class IssuePerspectiveCountry(BaseModel):
    code: str
    name: str

    @field_validator("*", mode="before")
    @classmethod
    def normalize_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        return _normalize_space(value)


class IssuePerspectiveSource(BaseModel):
    title: str | None = None
    url: str | None = None
    sourceName: str | None = None
    publishedAt: str | None = None

    @field_validator("*", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = _normalize_space(value)
        return normalized or None


class IssueCountryPerspectiveRequest(BaseModel):
    countryCode: str | None = None
    issueId: str | None = None
    issueTitle: str
    issueSummary: str | None = None
    issueBackground: str | None = None
    targetCountry: IssuePerspectiveCountry
    question: str | None = None
    sources: list[IssuePerspectiveSource] = Field(default_factory=list)

    @field_validator("issueTitle", mode="before")
    @classmethod
    def normalize_issue_title(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("issueTitle is required")
        normalized = _normalize_space(value)
        if not normalized:
            raise ValueError("issueTitle is required")
        return normalized

    @field_validator(
        "countryCode",
        "issueId",
        "issueSummary",
        "issueBackground",
        "question",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = _normalize_space(value)
        return normalized or None


class IssueCountryPerspectiveAnswerSource(BaseModel):
    title: str
    translatedTitle: str | None = None
    url: str | None = None
    sourceName: str | None = None
    publishedAt: str | None = None
    description: str | None = None


class IssueCountryPerspectiveAnswerSection(BaseModel):
    kind: str
    label: str
    content: str

    @field_validator("*", mode="before")
    @classmethod
    def normalize_section_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        return _cleanup_text(value)


class IssueCountryPerspectiveResponse(BaseModel):
    answerText: str
    speechText: str
    answerSections: list[IssueCountryPerspectiveAnswerSection] = Field(default_factory=list)
    sources: list[IssueCountryPerspectiveAnswerSource] = Field(default_factory=list)
    source: str = SOURCE_NAME
    query: str | None = None


class IssueCountryPerspectiveServiceError(RuntimeError):
    """Raised when country perspective search or summarization fails."""


@dataclass(frozen=True)
class _SearchAttemptSummary:
    query_count: int
    reviewed_result_count: int
    rejected_result_count: int


@dataclass(frozen=True)
class _PerspectiveSummary:
    answer_text: str
    answer_sections: list[IssueCountryPerspectiveAnswerSection]
    used_source_indexes: list[int]


def answer_issue_country_perspective(
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> IssueCountryPerspectiveResponse:
    started_at = time.perf_counter()
    queries = _build_search_queries(request_payload, trace_id=trace_id)
    query, search_results, search_summary = _search_brave_with_fallbacks(
        request_payload,
        queries,
        trace_id=trace_id,
    )

    if not search_results:
        return _build_no_evidence_response(
            request_payload,
            query=" | ".join(queries),
            search_summary=search_summary,
        )

    summary = _summarize_with_llm(
        request_payload,
        search_results,
        trace_id=trace_id,
    )
    answer_text = summary.answer_text
    if _is_low_confidence_country_perspective_answer(answer_text, len(search_results)):
        return _build_no_evidence_response(
            request_payload,
            query=query,
            search_summary=search_summary,
        )
    selected_sources = _select_sources_by_indexes(
        search_results,
        summary.used_source_indexes,
    )
    display_sources = _translate_source_titles_to_ko(
        selected_sources or search_results[:3],
        request_payload.targetCountry,
        trace_id=trace_id,
    )

    result = IssueCountryPerspectiveResponse(
        answerText=answer_text,
        speechText=_build_speech_text(answer_text),
        answerSections=summary.answer_sections,
        sources=display_sources,
        query=query,
    )
    logger.info(
        "[chatbot][issue-country-perspective][%s] answer_done total_ms=%.1f query=%s sources=%s length=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        query,
        len(search_results),
        len(answer_text),
    )
    return result


def _search_brave(
    query: str,
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> list[IssueCountryPerspectiveAnswerSource]:
    if not settings.brave_search_api_key.strip():
        raise IssueCountryPerspectiveServiceError("BRAVE_SEARCH_API_KEY is not configured.")

    started_at = time.perf_counter()
    locale = _search_locale_for_country(request_payload.targetCountry)
    search_params = {
        "q": query,
        "count": max(1, min(settings.issue_country_perspective_max_results, 10)),
        "freshness": BRAVE_SEARCH_RECENT_FRESHNESS,
        "safesearch": "moderate",
        "text_decorations": "false",
    }
    if locale.get("search_lang"):
        search_params["search_lang"] = locale["search_lang"]
    if locale.get("country"):
        search_params["country"] = locale["country"]

    try:
        with httpx.Client(
            timeout=settings.brave_search_timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = client.get(
                settings.brave_search_url,
                params=search_params,
                headers={
                    "Accept": "application/json",
                    "X-Subscription-Token": settings.brave_search_api_key,
                },
            )
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:300] if exc.response is not None else str(exc)
        raise IssueCountryPerspectiveServiceError(
            f"Brave Search HTTP error: {exc.response.status_code} {detail}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryPerspectiveServiceError("Brave Search read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryPerspectiveServiceError(
            f"Brave Search connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryPerspectiveServiceError(
            "Brave Search returned malformed JSON payload."
        ) from exc

    raw_results = payload.get("web", {}).get("results", [])
    if not isinstance(raw_results, list):
        raw_results = []

    results: list[IssueCountryPerspectiveAnswerSource] = []
    seen_urls: set[str] = set()
    for item in raw_results:
        if not isinstance(item, dict):
            continue
        title = _cleanup_text(str(item.get("title") or ""))
        url = str(item.get("url") or "").strip() or None
        if not title or not url or url in seen_urls:
            continue
        seen_urls.add(url)
        results.append(
            IssueCountryPerspectiveAnswerSource(
                title=title,
                url=url,
                sourceName=_extract_source_name(url),
                publishedAt=_normalize_age(item.get("age")),
                description=_cleanup_text(str(item.get("description") or "")) or None,
            )
        )
        if len(results) >= settings.issue_country_perspective_max_results:
            break

    logger.info(
        "[chatbot][issue-country-perspective][%s] brave_search_done elapsed_ms=%.1f query=%s results=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        query,
        len(results),
    )
    return results


def _search_brave_with_fallbacks(
    request_payload: IssueCountryPerspectiveRequest,
    queries: list[str],
    trace_id: str | None = None,
) -> tuple[str, list[IssueCountryPerspectiveAnswerSource], _SearchAttemptSummary]:
    first_query = queries[0] if queries else request_payload.issueTitle
    reviewed_result_count = 0
    rejected_result_count = 0
    for query in queries:
        results = _search_brave(query, request_payload, trace_id=trace_id)
        reviewed_result_count += len(results)
        filtered_results = _filter_country_perspective_results(request_payload, results)
        if filtered_results:
            rejected_result_count += len(results) - len(filtered_results)
            return query, filtered_results, _SearchAttemptSummary(
                query_count=len(queries),
                reviewed_result_count=reviewed_result_count,
                rejected_result_count=rejected_result_count,
            )
        if results:
            rejected_result_count += len(results)
            logger.info(
                "[chatbot][issue-country-perspective][%s] country_signal_filter_rejected query=%s raw_results=%s target_country=%s",
                trace_id or "-",
                query,
                len(results),
                request_payload.targetCountry.code,
            )
    return first_query, [], _SearchAttemptSummary(
        query_count=len(queries),
        reviewed_result_count=reviewed_result_count,
        rejected_result_count=rejected_result_count,
    )


def _build_no_evidence_response(
    request_payload: IssueCountryPerspectiveRequest,
    query: str | None = None,
    search_summary: _SearchAttemptSummary | None = None,
) -> IssueCountryPerspectiveResponse:
    issue_title = request_payload.issueTitle
    country_name = request_payload.targetCountry.name
    if search_summary and search_summary.reviewed_result_count > 0:
        answer_text = (
            f'"{issue_title}"에 대한 {country_name} 반응은 아직 확인 근거가 부족해요. '
            f"검색어 {search_summary.query_count}개로 외부 기사 "
            f"{search_summary.reviewed_result_count}건을 확인했지만, "
            f"그중 {search_summary.rejected_result_count}건은 제목, 요약, 출처에서 "
            f"{country_name}의 직접 반응이라고 볼 신호가 부족했어요. "
            "지금은 일반 국제 보도만으로 국가 입장을 정리하기 어려워요."
        )
    elif search_summary:
        answer_text = (
            f'"{issue_title}"에 대한 {country_name} 반응은 아직 확인 근거가 부족해요. '
            f"검색어 {search_summary.query_count}개로 확인했지만, 검토할 만한 "
            "외부 기사 결과가 잡히지 않았어요. 지금은 일반 국제 보도만으로 "
            "국가 입장을 정리하기 어려워요."
        )
    else:
        answer_text = (
            f'"{issue_title}"에 대한 {country_name} 반응은 아직 확인 근거가 부족해요. '
            "현지 반응이나 관점을 확인할 만한 외부 기사 근거를 찾지 못했어요. "
            "지금은 일반 국제 보도만으로 국가 입장을 정리하기 어려워요."
        )
    answer_sections = [
        IssueCountryPerspectiveAnswerSection(
            kind="CONCLUSION",
            label="결론",
            content=f'"{issue_title}"에 대한 {country_name}의 직접 반응은 아직 확인 근거가 부족해요.',
        ),
        IssueCountryPerspectiveAnswerSection(
            kind="EVIDENCE",
            label="근거",
            content=_no_evidence_detail(country_name, search_summary),
        ),
        IssueCountryPerspectiveAnswerSection(
            kind="CAUTION",
            label="주의",
            content="지금은 일반 국제 보도만으로 국가 입장을 정리하지 않을게요.",
        ),
    ]
    return IssueCountryPerspectiveResponse(
        answerText=answer_text,
        speechText=_build_speech_text(answer_text),
        answerSections=answer_sections,
        sources=[],
        query=query,
    )


def _no_evidence_detail(
    country_name: str,
    search_summary: _SearchAttemptSummary | None,
) -> str:
    if search_summary and search_summary.reviewed_result_count > 0:
        return (
            f"검색어 {search_summary.query_count}개로 외부 기사 "
            f"{search_summary.reviewed_result_count}건을 확인했지만, "
            f"{search_summary.rejected_result_count}건은 제목, 요약, 출처에서 "
            f"{country_name}의 직접 반응이라고 볼 신호가 부족했어요."
        )

    if search_summary:
        return (
            f"검색어 {search_summary.query_count}개로 확인했지만, 검토할 만한 "
            "외부 기사 결과가 잡히지 않았어요."
        )

    return "현지 반응이나 관점을 확인할 만한 외부 기사 근거를 찾지 못했어요."


def _is_low_confidence_country_perspective_answer(
    answer_text: str,
    source_count: int,
) -> bool:
    if source_count > 1:
        return False

    normalized = _normalize_space(answer_text).lower()
    low_confidence_markers = [
        "직접적인 인용은 제한",
        "직접 자료는 제한",
        "직접적인 반응은 제한",
        "관련자료가 제한",
        "근거가 부족",
        "확인이 필요",
        "explicit",
        "가능성이",
        "경향이",
        "추정",
    ]
    return any(marker.lower() in normalized for marker in low_confidence_markers)


def _filter_country_perspective_results(
    request_payload: IssueCountryPerspectiveRequest,
    results: list[IssueCountryPerspectiveAnswerSource],
) -> list[IssueCountryPerspectiveAnswerSource]:
    if not results:
        return []

    filtered: list[IssueCountryPerspectiveAnswerSource] = []
    for result in results:
        haystack = " ".join(
            part
            for part in [
                result.title,
                result.description,
                result.sourceName,
                result.url,
            ]
            if part
        )
        if _contains_target_country_signal(haystack, request_payload.targetCountry):
            filtered.append(result)

    return filtered[: settings.issue_country_perspective_max_results]


def _contains_target_country_signal(value: str, country: IssuePerspectiveCountry) -> bool:
    normalized = _normalize_space(value)
    if not normalized:
        return False

    country_code = country.code.upper()
    terms = COUNTRY_PERSPECTIVE_TERMS.get(country_code, [])
    for term in terms:
        if _contains_term(normalized, term):
            return True

    lowered = normalized.lower()
    for domain_hint in COUNTRY_RESULT_DOMAIN_HINTS.get(country_code, []):
        if domain_hint in lowered:
            return True

    return False


def _contains_term(value: str, term: str) -> bool:
    if not term:
        return False

    if re.fullmatch(r"[A-Za-z0-9.\s]+", term):
        pattern = r"(?<![A-Za-z0-9])" + re.escape(term).replace(r"\ ", r"\s+") + r"(?![A-Za-z0-9])"
        return re.search(pattern, value, flags=re.IGNORECASE) is not None

    return term.lower() in value.lower()


def _summarize_with_llm(
    request_payload: IssueCountryPerspectiveRequest,
    search_results: list[IssueCountryPerspectiveAnswerSource],
    trace_id: str | None = None,
) -> _PerspectiveSummary:
    if settings.llm_provider.lower() == "stub":
        raise IssueCountryPerspectiveServiceError("LLM provider is set to stub.")
    if not settings.gms_key.strip():
        raise IssueCountryPerspectiveServiceError("GMS_KEY is not configured.")

    payload = {
        "model": settings.openai_issue_country_perspective_model,
        "reasoning_effort": settings.openai_issue_country_perspective_reasoning_effort,
        "max_completion_tokens": settings.openai_issue_country_perspective_max_completion_tokens,
        "messages": _build_messages(request_payload, search_results),
        "response_format": {
            "type": "json_schema",
            "json_schema": _perspective_answer_response_schema(
                len(search_results),
            ),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=settings.openai_issue_country_perspective_timeout_seconds,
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
            "[chatbot][issue-country-perspective][%s] llm_http_done status=%s elapsed_ms=%.1f model=%s effort=%s total_tokens=%s reasoning_tokens=%s",
            trace_id or "-",
            response.status_code,
            (time.perf_counter() - started_at) * 1000,
            settings.openai_issue_country_perspective_model,
            settings.openai_issue_country_perspective_reasoning_effort,
            usage.get("total_tokens") if isinstance(usage, dict) else "-",
            completion_details.get("reasoning_tokens", "-"),
        )
    except httpx.HTTPStatusError as exc:
        error_body = exc.response.text if exc.response is not None else str(exc)
        raise IssueCountryPerspectiveServiceError(
            f"LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryPerspectiveServiceError("LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryPerspectiveServiceError(
            f"LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryPerspectiveServiceError("LLM returned malformed JSON payload.") from exc

    content = _extract_message_content(response_payload)
    summary = _parse_perspective_answer_response(content, len(search_results))
    answer_text = summary.answer_text
    if not answer_text:
        raise IssueCountryPerspectiveServiceError("LLM response content is empty.")
    return summary


def _build_messages(
    request_payload: IssueCountryPerspectiveRequest,
    search_results: list[IssueCountryPerspectiveAnswerSource],
) -> list[dict[str, str]]:
    system_prompt = """
You answer Korean chatbot questions about how a specific country views or is reacting to a news issue.

Rules:
- Return JSON only.
- Answer in Korean using warm 해요체. Prefer endings like "보고 있어요", "나왔어요", "어려워요", and avoid formal news/report endings like "습니다", "입니다", "합니다", "됩니다", "있습니다", or "없습니다".
- Use only the provided issue context and Brave Search result snippets. Do not invent facts, numbers, reactions, or official positions.
- The search results have already been filtered for target-country signals, but if they still do not directly support a target-country reaction to this exact issue, answer in 1 to 2 short Korean sentences that the evidence is not strong enough yet.
- Do not write speculative phrases such as "가능성이 있습니다", "경향이 있습니다", or "확인이 필요합니다" to fill space.
- Focus on the requested target country, not every related country.
- Put the answer in answerSections. Each section must be a separate JSON object.
- Use these section kinds only:
  CONCLUSION: one plain Korean 해요체 sentence about the country's main stance or reaction.
  EVIDENCE: one 해요체 sentence with up to 2 concrete evidence points. Do not include source names because the UI lists sources separately.
  CAUTION: one short 해요체 caveat only if approval status, data limits, or uncertainty matters.
- Use Korean labels such as "결론", "근거", "주의". Include CONCLUSION and EVIDENCE when evidence exists. Include CAUTION only when a real limitation matters.
- Put only the integer indexes of directly used searchResults in usedSourceIndexes.
- Do not invent source indexes. If evidence is not strong enough, use an empty usedSourceIndexes array.
- Avoid dense policy/report wording. Replace jargon like "preparedness" with easy Korean such as "대비".
- Do not write source/media names in section content, and do not add "소스:", "출처:", or markdown footnotes.
- Keep each section content to 1 short sentence that is easy to read on mobile.
- Do not output markdown tables.
""".strip()
    user_prompt = json.dumps(
        {
            "issue": {
                "title": request_payload.issueTitle,
                "summary": _limit_text(request_payload.issueSummary, 900),
                "background": _limit_text(request_payload.issueBackground, 900),
                "feedCountryCode": request_payload.countryCode,
            },
            "targetCountry": request_payload.targetCountry.model_dump(),
            "userQuestion": request_payload.question,
            "storedIssueSources": [
                _source_context_for_prompt(source)
                for source in request_payload.sources[:5]
                if source.title or source.url
            ],
            "searchResults": [
                _source_context_for_prompt(source, index=index)
                for index, source in enumerate(
                    search_results[: settings.issue_country_perspective_max_results],
                    start=1,
                )
            ],
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _source_context_for_prompt(
    source: IssuePerspectiveSource | IssueCountryPerspectiveAnswerSource,
    index: int | None = None,
) -> dict[str, str | int | None]:
    context: dict[str, str | int | None] = {
        "title": source.title,
        "publishedAt": source.publishedAt,
        "description": getattr(source, "description", None),
    }
    if index is not None:
        context["index"] = index
    return context


def _parse_perspective_answer_response(
    content: str,
    source_count: int,
) -> _PerspectiveSummary:
    try:
        parsed = json.loads(content)
    except json.JSONDecodeError as exc:
        raise IssueCountryPerspectiveServiceError(
            "LLM returned non-JSON perspective answer."
        ) from exc

    if not isinstance(parsed, dict):
        raise IssueCountryPerspectiveServiceError(
            "LLM perspective answer JSON is invalid."
        )

    raw_sections = parsed.get("answerSections")
    if not isinstance(raw_sections, list):
        raise IssueCountryPerspectiveServiceError(
            "LLM perspective answerSections is missing."
        )

    answer_sections = _parse_answer_sections(raw_sections)
    if not answer_sections:
        raise IssueCountryPerspectiveServiceError(
            "LLM perspective answerSections is empty."
        )

    raw_indexes = parsed.get("usedSourceIndexes")
    if not isinstance(raw_indexes, list):
        raise IssueCountryPerspectiveServiceError(
            "LLM usedSourceIndexes is missing."
        )

    used_source_indexes: list[int] = []
    for raw_index in raw_indexes:
        if not isinstance(raw_index, int):
            continue
        if raw_index < 1 or raw_index > source_count:
            continue
        if raw_index not in used_source_indexes:
            used_source_indexes.append(raw_index)

    answer_text = _answer_text_from_sections(answer_sections)
    return _PerspectiveSummary(
        answer_text=answer_text,
        answer_sections=answer_sections,
        used_source_indexes=used_source_indexes[:3],
    )


def _parse_answer_sections(
    raw_sections: list[object],
) -> list[IssueCountryPerspectiveAnswerSection]:
    answer_sections: list[IssueCountryPerspectiveAnswerSection] = []
    seen_kinds: set[str] = set()
    allowed_kinds = {"CONCLUSION", "EVIDENCE", "CAUTION", "CONTEXT"}

    for raw_section in raw_sections:
        if not isinstance(raw_section, dict):
            continue
        raw_kind = raw_section.get("kind")
        raw_label = raw_section.get("label")
        raw_content = raw_section.get("content")
        if not isinstance(raw_kind, str) or not isinstance(raw_content, str):
            continue
        kind = raw_kind.strip().upper()
        if kind not in allowed_kinds or kind in seen_kinds:
            continue
        content = _cleanup_answer_text(raw_content)
        if not content:
            continue
        label = raw_label.strip() if isinstance(raw_label, str) and raw_label.strip() else kind
        answer_sections.append(
            IssueCountryPerspectiveAnswerSection(
                kind=kind,
                label=_label_for_answer_section(kind, label),
                content=content,
            )
        )
        seen_kinds.add(kind)

    return answer_sections[:4]


def _label_for_answer_section(kind: str, fallback_label: str) -> str:
    labels = {
        "CONCLUSION": "결론",
        "EVIDENCE": "근거",
        "CAUTION": "주의",
        "CONTEXT": "맥락",
    }
    return labels.get(kind, fallback_label)


def _answer_text_from_sections(
    sections: list[IssueCountryPerspectiveAnswerSection],
) -> str:
    return "\n".join(
        f"{section.label}: {section.content}".strip()
        for section in sections
        if section.content.strip()
    ).strip()


def _select_sources_by_indexes(
    search_results: list[IssueCountryPerspectiveAnswerSource],
    used_source_indexes: list[int],
) -> list[IssueCountryPerspectiveAnswerSource]:
    selected_sources: list[IssueCountryPerspectiveAnswerSource] = []
    for source_index in used_source_indexes:
        array_index = source_index - 1
        if array_index < 0 or array_index >= len(search_results):
            continue
        selected_sources.append(search_results[array_index])
    return selected_sources


def _translate_source_titles_to_ko(
    sources: list[IssueCountryPerspectiveAnswerSource],
    target_country: IssuePerspectiveCountry,
    trace_id: str | None = None,
) -> list[IssueCountryPerspectiveAnswerSource]:
    if not sources:
        return []

    locale = _search_locale_for_country(target_country)
    translations = translate_titles_to_ko(
        [
            TitleTranslationItem(
                index=index,
                title=source.title,
                language=locale.get("search_lang"),
            )
            for index, source in enumerate(sources)
            if source.title
        ]
    )
    if translations:
        logger.info(
            "[chatbot][issue-country-perspective][%s] source_title_translation_done translated=%s total=%s",
            trace_id or "-",
            len(translations),
            len(sources),
        )

    return [
        source.model_copy(
            update={
                "translatedTitle": translations.get(index)
                or source.translatedTitle,
            }
        )
        for index, source in enumerate(sources)
    ]


def _perspective_answer_response_schema(source_count: int) -> dict[str, object]:
    return {
        "name": "issue_country_perspective_answer",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "answerSections": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": 4,
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "properties": {
                            "kind": {
                                "type": "string",
                                "enum": [
                                    "CONCLUSION",
                                    "EVIDENCE",
                                    "CAUTION",
                                    "CONTEXT",
                                ],
                            },
                            "label": {
                                "type": "string",
                                "minLength": 1,
                                "maxLength": 16,
                            },
                            "content": {
                                "type": "string",
                                "minLength": 1,
                                "maxLength": 360,
                            },
                        },
                        "required": ["kind", "label", "content"],
                    },
                },
                "usedSourceIndexes": {
                    "type": "array",
                    "maxItems": min(source_count, 3),
                    "items": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": max(source_count, 1),
                    },
                },
            },
            "required": ["answerSections", "usedSourceIndexes"],
        },
    }


def _build_search_queries(
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> list[str]:
    try:
        llm_queries = _generate_search_queries_with_llm(request_payload, trace_id=trace_id)
        if llm_queries:
            return llm_queries
    except IssueCountryPerspectiveServiceError as exc:
        logger.warning(
            "[chatbot][issue-country-perspective][%s] query_generation_failed detail=%s",
            trace_id or "-",
            str(exc),
        )

    return _build_fallback_search_queries(request_payload)


def _build_fallback_search_queries(
    request_payload: IssueCountryPerspectiveRequest,
) -> list[str]:
    title = _cleanup_query_text(request_payload.issueTitle)
    summary_keywords = _extract_keywords(request_payload.issueSummary)
    source_keywords = _extract_keywords(
        " ".join(source.title or "" for source in request_payload.sources[:5])
    )
    target_name = request_payload.targetCountry.name
    target_aliases = _search_aliases_for_country(request_payload.targetCountry)
    target_alias_text = " ".join(target_aliases[:3])
    queries = [
        _join_query_parts(title, target_alias_text, "news analysis"),
        _join_query_parts(title, target_name, "news"),
        _join_query_parts(title, target_name, "reaction perspective"),
        _join_query_parts(summary_keywords, target_alias_text, "news analysis"),
        _join_query_parts(summary_keywords, target_name, "news analysis"),
        _join_query_parts(source_keywords, target_alias_text, "news"),
        title,
    ]
    return _dedupe_queries(queries)


def _generate_search_queries_with_llm(
    request_payload: IssueCountryPerspectiveRequest,
    trace_id: str | None = None,
) -> list[str]:
    if settings.llm_provider.lower() == "stub":
        return []
    if not settings.gms_key.strip():
        return []

    payload = {
        "model": settings.openai_issue_country_perspective_model,
        "reasoning_effort": settings.openai_issue_country_perspective_reasoning_effort,
        "max_completion_tokens": 420,
        "messages": _build_query_generation_messages(request_payload),
        "response_format": {
            "type": "json_schema",
            "json_schema": _query_generation_response_schema(),
        },
    }
    client_request_id = trace_id or str(uuid4())
    started_at = time.perf_counter()
    try:
        with httpx.Client(
            timeout=min(settings.openai_issue_country_perspective_timeout_seconds, 12),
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
        raise IssueCountryPerspectiveServiceError(
            f"Query generation LLM HTTP error: {exc.response.status_code} {error_body}"
        ) from exc
    except httpx.ReadTimeout as exc:
        raise IssueCountryPerspectiveServiceError("Query generation LLM read timeout.") from exc
    except httpx.RequestError as exc:
        raise IssueCountryPerspectiveServiceError(
            f"Query generation LLM connection error: {exc.__class__.__name__}"
        ) from exc
    except ValueError as exc:
        raise IssueCountryPerspectiveServiceError(
            "Query generation LLM returned malformed JSON payload."
        ) from exc

    content = _extract_message_content(response_payload)
    try:
        parsed = json.loads(content)
    except json.JSONDecodeError as exc:
        raise IssueCountryPerspectiveServiceError(
            "Query generation LLM returned non-JSON content."
        ) from exc

    raw_queries = parsed.get("queries") if isinstance(parsed, dict) else None
    if not isinstance(raw_queries, list):
        return []

    queries = _dedupe_queries(
        [str(query)[:380] for query in raw_queries if isinstance(query, str)]
    )[:5]
    logger.info(
        "[chatbot][issue-country-perspective][%s] query_generation_done elapsed_ms=%.1f queries=%s",
        trace_id or "-",
        (time.perf_counter() - started_at) * 1000,
        queries,
    )
    return queries


def _build_query_generation_messages(
    request_payload: IssueCountryPerspectiveRequest,
) -> list[dict[str, str]]:
    target_locale = _search_locale_for_country(request_payload.targetCountry)
    target_language = _search_language_name_for_locale(target_locale)
    system_prompt = """
You generate Brave Search queries for finding how a target country may view, report, or be affected by a news issue.

Rules:
- Return JSON only.
- Create 3 to 5 search queries.
- Do not just append "reaction" to the Korean title.
- Translate or rewrite the issue into search-friendly terms when helpful.
- Include both direct-reaction queries and indirect mechanism queries.
- Use the target search language as the primary query language. English may be used for at most 1 fallback query.
- Do not output Korean queries unless Korean proper nouns or company names must remain searchable.
- Do not invent concrete facts, numbers, locations, people, or policies that are not supported by the provided context.
- Prefer broad, high-recall queries over over-specific queries.
""".strip()
    user_prompt = json.dumps(
        {
            "issue": {
                "title": request_payload.issueTitle,
                "summary": _limit_text(request_payload.issueSummary, 900),
                "background": _limit_text(request_payload.issueBackground, 900),
                "feedCountryCode": request_payload.countryCode,
            },
            "targetCountry": request_payload.targetCountry.model_dump(),
            "targetSearchLanguage": target_language,
            "braveSearchLocale": target_locale,
            "targetCountrySearchAliases": _search_aliases_for_country(
                request_payload.targetCountry
            ),
            "userQuestion": request_payload.question,
            "storedIssueSourceTitles": [
                source.title
                for source in request_payload.sources[:6]
                if source.title
            ],
        },
        ensure_ascii=False,
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _search_language_name_for_locale(locale: dict[str, str | None]) -> str:
    search_lang = locale.get("search_lang")
    if not search_lang:
        return "English"
    return BRAVE_SEARCH_LANGUAGE_NAMES.get(search_lang.lower(), "English")


def _search_aliases_for_country(country: IssuePerspectiveCountry) -> list[str]:
    aliases = [country.name, *COUNTRY_PERSPECTIVE_TERMS.get(country.code.upper(), [])]
    return _dedupe_queries(aliases)[:5]


def _query_generation_response_schema() -> dict[str, object]:
    return {
        "name": "issue_country_perspective_search_queries",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "queries": {
                    "type": "array",
                    "minItems": 3,
                    "maxItems": 5,
                    "items": {
                        "type": "string",
                        "minLength": 3,
                        "maxLength": 380,
                    },
                }
            },
            "required": ["queries"],
        },
    }


def _search_locale_for_country(country: IssuePerspectiveCountry) -> dict[str, str | None]:
    mapping = {
        "KOR": {"country": "KR", "search_lang": "ko"},
        "USA": {"country": "US", "search_lang": "en"},
        "JPN": {"country": "JP", "search_lang": "jp"},
        "CHN": {"country": "CN", "search_lang": "zh-hans"},
        "TWN": {"country": "TW", "search_lang": "zh-hant"},
        "RUS": {"country": "RU", "search_lang": "ru"},
        "IRN": {"country": "IR", "search_lang": "fa"},
        "ISR": {"country": "IL", "search_lang": "he"},
        "SAU": {"country": "SA", "search_lang": "ar"},
        "NLD": {"country": "NL", "search_lang": "nl"},
        "DEU": {"country": "DE", "search_lang": "de"},
        "FRA": {"country": "FR", "search_lang": "fr"},
        "GBR": {"country": "GB", "search_lang": "en"},
        "IND": {"country": "IN", "search_lang": "en"},
        "VNM": {"country": "VN", "search_lang": "vi"},
        "ARG": {"country": "AR", "search_lang": "es"},
        "AUS": {"country": "AU", "search_lang": "en"},
        "AUT": {"country": "AT", "search_lang": "de"},
        "BEL": {"country": "BE", "search_lang": "nl"},
        "BRA": {"country": "BR", "search_lang": "pt-br"},
        "CAN": {"country": "CA", "search_lang": "en"},
        "CHL": {"country": "CL", "search_lang": "es"},
        "DNK": {"country": "DK", "search_lang": "da"},
        "FIN": {"country": "FI", "search_lang": "fi"},
        "GRC": {"country": "GR", "search_lang": "en"},
        "HKG": {"country": "HK", "search_lang": "zh-hant"},
        "IDN": {"country": "ID", "search_lang": "en"},
        "ITA": {"country": "IT", "search_lang": "it"},
        "MYS": {"country": "MY", "search_lang": "ms"},
        "MEX": {"country": "MX", "search_lang": "es"},
        "NZL": {"country": "NZ", "search_lang": "en"},
        "NOR": {"country": "NO", "search_lang": "nb"},
        "POL": {"country": "PL", "search_lang": "pl"},
        "PRT": {"country": "PT", "search_lang": "pt-pt"},
        "PHL": {"country": "PH", "search_lang": "en"},
        "SGP": {"country": "SG", "search_lang": "en"},
        "ZAF": {"country": "ZA", "search_lang": "en"},
        "ESP": {"country": "ES", "search_lang": "es"},
        "SWE": {"country": "SE", "search_lang": "sv"},
        "CHE": {"country": "CH", "search_lang": "de"},
        "TUR": {"country": "TR", "search_lang": "tr"},
        "MMR": {"country": None, "search_lang": "en"},
        "VUT": {"country": None, "search_lang": "en"},
        "BHS": {"country": None, "search_lang": "en"},
    }
    locale = mapping.get(country.code.upper(), {"country": "US", "search_lang": "en"}).copy()
    brave_country = locale.get("country")
    if brave_country and brave_country.upper() not in BRAVE_SEARCH_SUPPORTED_COUNTRIES:
        locale["country"] = None
    search_lang = locale.get("search_lang")
    if search_lang and search_lang.lower() not in BRAVE_SEARCH_SUPPORTED_LANGUAGES:
        locale["search_lang"] = "en"
    return locale


def _join_query_parts(*parts: str | None) -> str:
    return " ".join(part for part in parts if part).strip()[:380]


def _dedupe_queries(queries: list[str]) -> list[str]:
    seen: set[str] = set()
    deduped: list[str] = []
    for query in queries:
        normalized = _normalize_space(query)
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(normalized)
    return deduped


def _cleanup_query_text(value: str) -> str:
    return _normalize_space(re.sub(r"[\"'“”‘’]+", " ", value))


def _extract_keywords(value: str | None) -> str:
    if not value:
        return ""
    normalized = re.sub(r"[^0-9A-Za-z가-힣\s]+", " ", value)
    tokens = [token for token in normalized.split() if len(token) >= 2]
    return " ".join(tokens[:10])


def _extract_message_content(response_payload: dict[str, object]) -> str:
    choices = response_payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise IssueCountryPerspectiveServiceError("LLM response does not contain choices.")
    first_choice = choices[0]
    if not isinstance(first_choice, dict):
        raise IssueCountryPerspectiveServiceError("LLM response choice is invalid.")
    message = first_choice.get("message")
    if not isinstance(message, dict):
        raise IssueCountryPerspectiveServiceError("LLM response message is invalid.")
    refusal = message.get("refusal")
    if isinstance(refusal, str) and refusal.strip():
        raise IssueCountryPerspectiveServiceError(f"LLM refusal: {refusal.strip()}")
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
    raise IssueCountryPerspectiveServiceError("LLM response content is empty.")


def _normalize_age(value: object) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _extract_source_name(url: str) -> str | None:
    match = re.match(r"^https?://(?:www\.)?([^/]+)", url)
    return match.group(1) if match else None


def _normalize_space(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def _cleanup_text(value: str) -> str:
    without_tags = re.sub(r"<[^>]+>", " ", value)
    return _normalize_space(without_tags)


def _cleanup_answer_text(content: str) -> str:
    normalized = content.strip()
    if normalized.startswith("```"):
        normalized = normalized.strip("`")
        if normalized.lower().startswith("text"):
            normalized = normalized[4:]
    normalized = normalized.strip().strip('"').strip("'")
    normalized = "\n".join(
        re.sub(r"\s*(?:소스|출처)\s*[:：]\s*.+$", "", line).rstrip()
        for line in normalized.splitlines()
        if not re.match(r"^\s*(?:소스|출처)\s*[:：]", line, flags=re.IGNORECASE)
    )
    return re.sub(r"\n{3,}", "\n\n", normalized)


def _limit_text(value: str | None, max_length: int) -> str | None:
    if not value:
        return None
    normalized = _normalize_space(value)
    if len(normalized) <= max_length:
        return normalized
    return normalized[:max_length].rstrip() + "..."


def _build_speech_text(answer_text: str) -> str:
    compact = re.sub(r"\s+", " ", answer_text).strip()
    if len(compact) <= 220:
        return compact
    sentence_match = re.match(r"^(.{1,220}?[.!?。]|.{1,220}?다\.)", compact)
    if sentence_match:
        return sentence_match.group(1).strip()
    return compact[:220].rstrip() + "..."
