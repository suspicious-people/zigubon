from __future__ import annotations

import hashlib
from dataclasses import dataclass

from pydantic import ValidationError

from app.core.config import settings
from app.db.repos.summary_repo import (
    find_current_issue_summary_source_articles,
    find_display_issue_summary_candidates,
    find_issue_keywords,
    find_issue_summary_article_ids,
    find_issue_summary_state,
    mark_issue_summary_failed,
    replace_issue_summary_articles,
    upsert_issue_summary,
)
from app.summarization.summarizer import (
    NEWS_SUMMARY_PROMPT_VERSION,
    NewsSummaryRequest,
    NewsSummaryServiceError,
    summarize_news_issue,
)

REASON_SOURCE_NOT_FOUND = "ISSUE_SUMMARY_SOURCE_NOT_FOUND"
REASON_RELEVANT_SOURCE_NOT_FOUND = "ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND"
REASON_AI_UNAVAILABLE = "AI-503"
REASON_AI_TIMEOUT = "AI-504"
REASON_AI_INVALID_RESPONSE = "AI-502"
REASON_AI_ERROR = "AI-500"


@dataclass(frozen=True)
class IssueSummaryPipelineReport:
    total: int
    generated: int
    skipped: int
    failed: int


def generate_pipeline_summaries(pipeline_run_id: int) -> IssueSummaryPipelineReport:
    if not settings.news_summary_generation_enabled:
        return IssueSummaryPipelineReport(total=0, generated=0, skipped=0, failed=0)

    candidates = find_display_issue_summary_candidates(
        pipeline_run_id,
        settings.news_summary_root_limit_per_country,
    )
    generated = 0
    skipped = 0
    failed = 0

    for candidate in candidates:
        issue_id = str(candidate["id"])
        trace_id = f"pipeline-summary:{pipeline_run_id}:{issue_id}"

        try:
            source_articles = find_current_issue_summary_source_articles(issue_id)
            source_article_ids = [article["id"] for article in source_articles]

            if not source_articles:
                mark_issue_summary_failed(
                    issue_id,
                    REASON_SOURCE_NOT_FOUND,
                    "No source articles are available.",
                )
                failed += 1
                continue

            if _is_reusable_summary(candidate["issue_type"], issue_id, source_article_ids):
                skipped += 1
                continue

            payload = NewsSummaryRequest(
                issue_id=issue_id,
                issue_type=candidate["issue_type"],
                title=candidate["title"],
                keywords=find_issue_keywords(issue_id),
                country_code=candidate["country_code"],
                country_name=candidate["country_name"],
                article_count=candidate["article_count"],
                hot_score=candidate["hot_score"],
                articles=source_articles,
            )
            response = summarize_news_issue(payload, trace_id=trace_id)
            used_article_ids = _filter_used_article_ids(
                response.used_article_ids,
                source_article_ids,
            )

            if not used_article_ids:
                mark_issue_summary_failed(
                    issue_id,
                    REASON_RELEVANT_SOURCE_NOT_FOUND,
                    "No relevant summary source articles were returned.",
                )
                failed += 1
                continue

            upsert_issue_summary(
                issue_id,
                response.summary_ko,
                response.background_ko,
                response.prompt_version,
                response.model,
                _source_article_ids_hash(source_article_ids),
                fallback_type=response.fallback_type,
            )
            replace_issue_summary_articles(issue_id, used_article_ids)

            generated += 1
        except NewsSummaryServiceError as exc:
            mark_issue_summary_failed(
                issue_id,
                _failure_reason_from_summary_error(exc),
                str(exc),
            )
            failed += 1
        except ValidationError as exc:
            mark_issue_summary_failed(
                issue_id,
                REASON_AI_INVALID_RESPONSE,
                str(exc),
            )
            failed += 1
        except Exception as exc:
            mark_issue_summary_failed(issue_id, REASON_AI_ERROR, exc.__class__.__name__)
            failed += 1

    return IssueSummaryPipelineReport(
        total=len(candidates),
        generated=generated,
        skipped=skipped,
        failed=failed,
    )


def _failure_reason_from_summary_error(exc: NewsSummaryServiceError) -> str:
    message = str(exc)
    if "relevance validation rejected all source articles" in message:
        return REASON_RELEVANT_SOURCE_NOT_FOUND
    if "read timeout" in message.lower():
        return REASON_AI_TIMEOUT
    if "HTTP error: 503" in message:
        return REASON_AI_UNAVAILABLE
    if "HTTP error: 502" in message:
        return REASON_AI_INVALID_RESPONSE
    return REASON_AI_ERROR


def _is_reusable_summary(
    issue_type: str,
    issue_id: str,
    source_article_ids: list[str],
) -> bool:
    state = find_issue_summary_state(issue_id)
    requires_background = issue_type != "SUB"
    if (
        state is None
        or state["status"] != "READY"
        or not state["has_summary"]
        or (requires_background and not state["has_background"])
        or state["prompt_version"] != NEWS_SUMMARY_PROMPT_VERSION
    ):
        return False

    source_article_ids_hash = state.get("source_article_ids_hash")
    if source_article_ids_hash:
        return source_article_ids_hash == _source_article_ids_hash(source_article_ids)

    previous_article_ids = find_issue_summary_article_ids(issue_id)
    return previous_article_ids == source_article_ids


def _filter_used_article_ids(
    used_article_ids: list[str],
    source_article_ids: list[str],
) -> list[str]:
    source_article_id_set = set(source_article_ids)
    filtered_article_ids: list[str] = []
    seen: set[str] = set()
    for article_id in used_article_ids or []:
        normalized_id = str(article_id).strip()
        if normalized_id not in source_article_id_set or normalized_id in seen:
            continue
        seen.add(normalized_id)
        filtered_article_ids.append(normalized_id)
    return filtered_article_ids


def _source_article_ids_hash(article_ids: list[str]) -> str:
    normalized = "\n".join(str(article_id) for article_id in article_ids)
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()
