from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import time
from contextlib import contextmanager
from dataclasses import asdict, dataclass, replace
from typing import Any, Iterator, Sequence

from app.db.postgres import get_connection
from app.db.repos import summary_repo
from app.summarization import summarizer
from app.summarization.summarizer import (
    NewsSummaryArticlePayload,
    NewsSummaryGenerationMetrics,
    NewsSummaryRequest,
)


@dataclass(frozen=True)
class WeightProfile:
    name: str
    vector: float
    cluster: float
    keyword: float
    recency: float


@dataclass(frozen=True)
class SelectionMode:
    name: str
    vector_selection_enabled: bool
    vector_expansion_enabled: bool
    weight_profile: WeightProfile | None = None


WEIGHT_PROFILES = {
    "current": WeightProfile(
        name="current",
        vector=summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT,
        cluster=summarizer.VECTOR_SELECTION_RANK_WEIGHT,
        keyword=summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT,
        recency=summarizer.VECTOR_SELECTION_RECENCY_WEIGHT,
    ),
    "a": WeightProfile(
        name="a",
        vector=0.30,
        cluster=0.35,
        keyword=0.25,
        recency=0.10,
    ),
    "b": WeightProfile(
        name="b",
        vector=0.25,
        cluster=0.40,
        keyword=0.25,
        recency=0.10,
    ),
    "c": WeightProfile(
        name="c",
        vector=0.30,
        cluster=0.30,
        keyword=0.30,
        recency=0.10,
    ),
}


DEFAULT_MODES = (
    SelectionMode(
        name="baseline_off",
        vector_selection_enabled=False,
        vector_expansion_enabled=False,
    ),
    SelectionMode(
        name="pgvector_rerank_on",
        vector_selection_enabled=True,
        vector_expansion_enabled=False,
        weight_profile=WEIGHT_PROFILES["current"],
    ),
    SelectionMode(
        name="hnsw_expansion_on",
        vector_selection_enabled=True,
        vector_expansion_enabled=True,
        weight_profile=WEIGHT_PROFILES["current"],
    ),
)


def compare_pipeline_selection_modes(
    pipeline_run_id: int | None = None,
    root_limit_per_country: int | None = None,
    issue_limit: int = 10,
    weight_profile: str = "current",
    max_source_article_count: int | None = None,
    target_scan_limit: int | None = None,
) -> dict[str, Any]:
    resolved_pipeline_run_id = pipeline_run_id or _find_latest_pipeline_run_id()
    resolved_root_limit = root_limit_per_country or int(
        summary_repo.settings.news_summary_root_limit_per_country
    )
    modes = _selection_modes_for_weight_profile(weight_profile)
    targets = summary_repo.find_display_issue_summary_candidates(
        resolved_pipeline_run_id,
        resolved_root_limit,
    )
    if target_scan_limit is not None:
        targets = targets[: max(0, target_scan_limit)]
    targets = _filter_target_issues(
        targets,
        issue_limit=issue_limit,
        max_source_article_count=max_source_article_count,
    )

    return {
        "pipeline_run_id": resolved_pipeline_run_id,
        "root_limit_per_country": resolved_root_limit,
        "issue_limit": issue_limit,
        "weight_profile": weight_profile,
        "max_source_article_count": max_source_article_count,
        "target_scan_limit": target_scan_limit,
        "modes": [asdict(mode) for mode in modes],
        "issues": [compare_issue_selection_modes(target, modes) for target in targets],
    }


def compare_issue_selection_modes(
    issue: dict[str, Any],
    modes: Sequence[SelectionMode] = DEFAULT_MODES,
) -> dict[str, Any]:
    issue_result = {
        "issue_id": str(issue["id"]),
        "issue_type": issue["issue_type"],
        "title": issue["title"],
        "country_code": issue.get("country_code"),
        "country_name": issue.get("country_name"),
        "hot_score": issue.get("hot_score"),
        "article_count": issue.get("article_count"),
        "modes": [],
    }

    baseline_source_ids: list[str] = []
    baseline_selected_ids: list[str] = []
    for mode in modes:
        mode_result = _compare_issue_mode(issue, mode)
        mode_source_ids = mode_result.pop("_source_article_ids", [])
        if not baseline_source_ids:
            baseline_source_ids = mode_source_ids
        if not baseline_selected_ids:
            baseline_selected_ids = mode_result.get("selected_article_ids", [])
        mode_result["source_ids_added_from_baseline"] = [
            article_id
            for article_id in mode_source_ids
            if article_id not in baseline_source_ids
        ]
        mode_result["source_ids_removed_from_baseline"] = [
            article_id
            for article_id in baseline_source_ids
            if article_id not in mode_source_ids
        ]
        mode_result["selected_ids_added_from_baseline"] = [
            article_id
            for article_id in mode_result.get("selected_article_ids", [])
            if article_id not in baseline_selected_ids
        ]
        mode_result["selected_ids_removed_from_baseline"] = [
            article_id
            for article_id in baseline_selected_ids
            if article_id not in mode_result.get("selected_article_ids", [])
        ]
        issue_result["modes"].append(mode_result)

    return issue_result


def _filter_target_issues(
    targets: Sequence[dict[str, Any]],
    issue_limit: int,
    max_source_article_count: int | None,
) -> list[dict[str, Any]]:
    selected: list[dict[str, Any]] = []
    for target in targets:
        if len(selected) >= max(0, issue_limit):
            break
        if max_source_article_count is not None:
            source_count = len(
                summary_repo.find_current_issue_summary_source_articles(
                    str(target["id"])
                )
            )
            if source_count > max_source_article_count:
                continue
        selected.append(target)
    return selected


def _compare_issue_mode(
    issue: dict[str, Any],
    mode: SelectionMode,
) -> dict[str, Any]:
    started_at = time.perf_counter()
    with _temporary_mode_settings(mode):
        source_articles = summary_repo.find_current_issue_summary_source_articles(
            str(issue["id"])
        )
        source_article_ids = [str(article["id"]) for article in source_articles]
        if not source_articles:
            return {
                "mode": mode.name,
                "weight_profile": _mode_weight_profile_name(mode),
                "weights": _mode_weight_payload(mode),
                "source_article_count": 0,
                "_source_article_ids": [],
                "source_article_ids_hash": _source_article_ids_hash([]),
                "candidate_count": 0,
                "selected_count": 0,
                "selected_article_ids": [],
                "selected_articles": [],
                "warnings": ["source_articles_not_found", "empty_fallback"],
                "fallback_type": "EMPTY_FALLBACK",
                "llm_call_count": 0,
                "vector_eligible_count": 0,
                "vector_selection_enabled": mode.vector_selection_enabled,
                "vector_selection_applied": False,
                "vector_fallback_to_deterministic": False,
                "elapsed_ms": _elapsed_ms(started_at),
            }

        payload = NewsSummaryRequest(
            issue_id=str(issue["id"]),
            issue_type=issue["issue_type"],
            title=issue["title"],
            keywords=summary_repo.find_issue_keywords(str(issue["id"])),
            country_code=issue.get("country_code"),
            country_name=issue.get("country_name"),
            article_count=issue.get("article_count"),
            hot_score=issue.get("hot_score"),
            articles=source_articles,
        )
        candidate_articles = summarizer._select_relevance_candidate_articles(
            payload.articles
        )
        metrics = NewsSummaryGenerationMetrics(candidate_count=len(candidate_articles))
        selected_articles, warnings = summarizer._select_deterministic_prompt_articles(
            payload,
            candidate_articles,
            trace_id=f"selection-compare:{mode.name}:{issue['id']}",
            metrics=metrics,
        )
        metrics.selected_count = len(selected_articles)
        metrics.used_article_count = len(selected_articles)

        return {
            "mode": mode.name,
            "weight_profile": _mode_weight_profile_name(mode),
            "weights": _mode_weight_payload(mode),
            "source_article_count": len(source_articles),
            "_source_article_ids": source_article_ids,
            "source_article_ids_hash": _source_article_ids_hash(source_article_ids),
            "candidate_count": len(candidate_articles),
            "selected_count": len(selected_articles),
            "selected_article_ids": [article.id for article in selected_articles],
            "selected_articles": [
                _article_summary(article, payload) for article in selected_articles
            ],
            "warnings": warnings,
            "fallback_type": "NORMAL" if selected_articles else "EMPTY_FALLBACK",
            "llm_call_count": metrics.llm_call_count,
            "vector_eligible_count": metrics.vector_eligible_count,
            "vector_selection_enabled": metrics.vector_selection_enabled,
            "vector_selection_applied": metrics.vector_selection_applied,
            "vector_fallback_to_deterministic": (
                metrics.vector_fallback_to_deterministic
            ),
            "elapsed_ms": _elapsed_ms(started_at),
        }


@contextmanager
def _temporary_mode_settings(mode: SelectionMode) -> Iterator[None]:
    original_repo_settings = summary_repo.settings
    original_summarizer_settings = summarizer.settings
    original_weights = (
        summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT,
        summarizer.VECTOR_SELECTION_RANK_WEIGHT,
        summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT,
        summarizer.VECTOR_SELECTION_RECENCY_WEIGHT,
    )
    next_settings = replace(
        original_summarizer_settings,
        news_summary_vector_selection_enabled=mode.vector_selection_enabled,
        news_summary_vector_expansion_enabled=mode.vector_expansion_enabled,
        news_summary_relevance_llm_enabled=False,
    )
    summary_repo.settings = next_settings
    summarizer.settings = next_settings
    if mode.weight_profile is not None:
        summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT = mode.weight_profile.vector
        summarizer.VECTOR_SELECTION_RANK_WEIGHT = mode.weight_profile.cluster
        summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT = mode.weight_profile.keyword
        summarizer.VECTOR_SELECTION_RECENCY_WEIGHT = mode.weight_profile.recency
    try:
        yield
    finally:
        summary_repo.settings = original_repo_settings
        summarizer.settings = original_summarizer_settings
        (
            summarizer.VECTOR_SELECTION_SIMILARITY_WEIGHT,
            summarizer.VECTOR_SELECTION_RANK_WEIGHT,
            summarizer.VECTOR_SELECTION_KEYWORD_WEIGHT,
            summarizer.VECTOR_SELECTION_RECENCY_WEIGHT,
        ) = original_weights


def _selection_modes_for_weight_profile(weight_profile: str) -> tuple[SelectionMode, ...]:
    if weight_profile == "current":
        return DEFAULT_MODES

    if weight_profile == "all":
        profiles = tuple(WEIGHT_PROFILES.values())
    else:
        try:
            profiles = (WEIGHT_PROFILES[weight_profile],)
        except KeyError as exc:
            raise ValueError(f"Unknown weight profile: {weight_profile}") from exc

    modes: list[SelectionMode] = [
        SelectionMode(
            name="baseline_off",
            vector_selection_enabled=False,
            vector_expansion_enabled=False,
        )
    ]
    for profile in profiles:
        suffix = f"_{profile.name}"
        modes.extend(
            [
                SelectionMode(
                    name=f"pgvector_rerank_on{suffix}",
                    vector_selection_enabled=True,
                    vector_expansion_enabled=False,
                    weight_profile=profile,
                ),
                SelectionMode(
                    name=f"hnsw_expansion_on{suffix}",
                    vector_selection_enabled=True,
                    vector_expansion_enabled=True,
                    weight_profile=profile,
                ),
            ]
        )
    return tuple(modes)


def _mode_weight_profile_name(mode: SelectionMode) -> str | None:
    if mode.weight_profile is None:
        return None
    return mode.weight_profile.name


def _mode_weight_payload(mode: SelectionMode) -> dict[str, float] | None:
    if mode.weight_profile is None:
        return None
    return {
        "vector": mode.weight_profile.vector,
        "cluster": mode.weight_profile.cluster,
        "keyword": mode.weight_profile.keyword,
        "recency": mode.weight_profile.recency,
    }


def _find_latest_pipeline_run_id() -> int:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id
                FROM pipeline_runs
                WHERE status = 'COMPLETED'
                ORDER BY run_at DESC
                LIMIT 1
                """
            )
            row = cur.fetchone()
            if row is None:
                raise RuntimeError("No completed pipeline run found.")
            return int(row[0])


def _source_article_ids_hash(article_ids: list[str]) -> str:
    normalized = "\n".join(str(article_id) for article_id in article_ids)
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def _elapsed_ms(started_at: float) -> float:
    return round((time.perf_counter() - started_at) * 1000, 1)


def _article_summary(
    article: NewsSummaryArticlePayload,
    request_payload: NewsSummaryRequest,
) -> dict[str, Any]:
    return {
        "id": article.id,
        "title": article.title,
        "source_name": article.source_name,
        "published_at": article.published_at,
        "cluster_score": article.cluster_score,
        "vector_similarity": article.vector_similarity,
        "keyword_overlap": summarizer._keyword_overlap_score(
            request_payload,
            article,
        ),
        "recency_score": summarizer._article_recency_score(article),
    }


def build_labeling_rows(report: dict[str, Any]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for issue in report.get("issues", []):
        baseline_articles_by_id = _baseline_selected_articles_by_id(issue)
        for mode in issue.get("modes", []):
            if not mode.get("vector_selection_enabled"):
                continue
            selected_added_ids = set(mode.get("selected_ids_added_from_baseline", []))
            selected_removed_ids = set(
                mode.get("selected_ids_removed_from_baseline", [])
            )
            if not selected_added_ids and not selected_removed_ids:
                continue
            for article in mode.get("selected_articles", []):
                article_id = str(article.get("id"))
                if article_id not in selected_added_ids:
                    continue
                rows.append(
                    _labeling_row(
                        issue=issue,
                        mode=mode,
                        article=article,
                        article_id=article_id,
                        change_type="selected_added",
                        baseline_selected=False,
                        selected_added_count=len(selected_added_ids),
                        selected_removed_count=len(selected_removed_ids),
                    )
                )
            for article_id in mode.get("selected_ids_removed_from_baseline", []):
                article = baseline_articles_by_id.get(str(article_id), {})
                rows.append(
                    _labeling_row(
                        issue=issue,
                        mode=mode,
                        article=article,
                        article_id=str(article_id),
                        change_type="selected_removed",
                        baseline_selected=True,
                        selected_added_count=len(selected_added_ids),
                        selected_removed_count=len(selected_removed_ids),
                    )
                )
    return rows


def _baseline_selected_articles_by_id(issue: dict[str, Any]) -> dict[str, dict[str, Any]]:
    for mode in issue.get("modes", []):
        if mode.get("vector_selection_enabled"):
            continue
        return {
            str(article.get("id")): article
            for article in mode.get("selected_articles", [])
            if article.get("id") is not None
        }
    return {}


def _labeling_row(
    *,
    issue: dict[str, Any],
    mode: dict[str, Any],
    article: dict[str, Any],
    article_id: str,
    change_type: str,
    baseline_selected: bool,
    selected_added_count: int,
    selected_removed_count: int,
) -> dict[str, Any]:
    return {
        "label": "",
        "issue_id": issue.get("issue_id"),
        "issue_type": issue.get("issue_type"),
        "issue_title": issue.get("title"),
        "mode": mode.get("mode"),
        "weight_profile": mode.get("weight_profile"),
        "change_type": change_type,
        "source_mode": _source_mode_for_article(mode, article_id),
        "baseline_selected": baseline_selected,
        "article_id": article_id,
        "article_title": article.get("title"),
        "source_name": article.get("source_name"),
        "published_at": article.get("published_at"),
        "cluster_score": article.get("cluster_score"),
        "vector_similarity": article.get("vector_similarity"),
        "keyword_overlap": article.get("keyword_overlap"),
        "recency_score": article.get("recency_score"),
        "selected_added_count": selected_added_count,
        "selected_removed_count": selected_removed_count,
        "label_guide": "PASS/BROAD/WRONG",
    }


def _source_mode_for_article(mode: dict[str, Any], article_id: str) -> str:
    source_added_ids = set(mode.get("source_ids_added_from_baseline", []))
    if article_id in source_added_ids:
        return "source_added"
    source_removed_ids = set(mode.get("source_ids_removed_from_baseline", []))
    if article_id in source_removed_ids:
        return "source_removed"
    return "source_existing"


def write_labeling_tsv(report: dict[str, Any]) -> None:
    fieldnames = [
        "label",
        "issue_id",
        "issue_type",
        "issue_title",
        "mode",
        "weight_profile",
        "change_type",
        "source_mode",
        "baseline_selected",
        "article_id",
        "article_title",
        "source_name",
        "published_at",
        "cluster_score",
        "vector_similarity",
        "keyword_overlap",
        "recency_score",
        "selected_added_count",
        "selected_removed_count",
        "label_guide",
    ]
    writer = csv.DictWriter(
        sys.stdout,
        fieldnames=fieldnames,
        delimiter="\t",
        lineterminator="\n",
    )
    writer.writeheader()
    writer.writerows(build_labeling_rows(report))


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Compare news summary source article selection modes."
    )
    parser.add_argument("--pipeline-run-id", type=int)
    parser.add_argument("--root-limit-per-country", type=int)
    parser.add_argument("--issue-limit", type=int, default=10)
    parser.add_argument(
        "--max-source-article-count",
        type=int,
        help="Only compare issues whose current summary source article count is at or below this value.",
    )
    parser.add_argument(
        "--target-scan-limit",
        type=int,
        help="Scan this many display candidates before applying source-count filtering.",
    )
    parser.add_argument(
        "--weight-profile",
        choices=[*WEIGHT_PROFILES.keys(), "all"],
        default="current",
        help="Temporary hybrid score weights to compare without changing runtime defaults.",
    )
    parser.add_argument(
        "--output-format",
        choices=["json", "labeling-tsv"],
        default="json",
        help="Use labeling-tsv to print selected article changes for PASS/BROAD/WRONG review.",
    )
    parser.add_argument("--compact", action="store_true")
    args = parser.parse_args()

    report = compare_pipeline_selection_modes(
        pipeline_run_id=args.pipeline_run_id,
        root_limit_per_country=args.root_limit_per_country,
        issue_limit=args.issue_limit,
        weight_profile=args.weight_profile,
        max_source_article_count=args.max_source_article_count,
        target_scan_limit=args.target_scan_limit,
    )
    if args.output_format == "labeling-tsv":
        write_labeling_tsv(report)
        return

    print(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=None if args.compact else 2,
        )
    )


if __name__ == "__main__":
    main()
