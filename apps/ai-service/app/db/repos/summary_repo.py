from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from psycopg2.extras import execute_values

from app.core.config import settings
from app.db.postgres import get_connection


SUMMARY_SOURCE_ARTICLE_SCAN_LIMIT = 100
SUMMARY_SOURCE_ARTICLE_PAGE_SIZE = 20
SUMMARY_SOURCE_ARTICLE_LIMIT = SUMMARY_SOURCE_ARTICLE_SCAN_LIMIT

logger = logging.getLogger("ai_service.summary_repo")


def find_display_issue_summary_candidates(
    pipeline_run_id: int,
    root_limit_per_country: int,
) -> list[dict[str, Any]]:
    sql = """
        WITH ranked_roots AS (
            SELECT
                issues.id,
                issues.issue_type,
                issues.title_ko,
                issues.article_count,
                issues.hot_score,
                countries.iso3 AS country_code,
                countries.name_ko AS country_name,
                ROW_NUMBER() OVER (
                    PARTITION BY issues.representative_country_id
                    ORDER BY issues.hot_score DESC
                ) AS country_rank
            FROM issues
            JOIN countries ON countries.id = issues.representative_country_id
            WHERE issues.pipeline_run_id = %s
              AND issues.issue_type = 'ROOT'
              AND countries.is_active = TRUE
        ),
        display_roots AS (
            SELECT
                id,
                issue_type,
                title_ko,
                article_count,
                hot_score,
                country_code,
                country_name,
                country_rank
            FROM ranked_roots
            WHERE country_rank <= %s
        ),
        summary_candidates AS (
            SELECT
                id,
                issue_type,
                title_ko,
                article_count,
                hot_score,
                country_code,
                country_name,
                country_rank,
                0 AS issue_type_rank
            FROM display_roots
            UNION ALL
            SELECT
                child_issues.id,
                child_issues.issue_type,
                child_issues.title_ko,
                child_issues.article_count,
                child_issues.hot_score,
                display_roots.country_code,
                display_roots.country_name,
                display_roots.country_rank,
                1 AS issue_type_rank
            FROM issues child_issues
            JOIN display_roots ON display_roots.id = child_issues.parent_id
            WHERE child_issues.issue_type = 'SUB'
        )
        SELECT
            id,
            issue_type,
            title_ko,
            article_count,
            hot_score,
            country_code,
            country_name
        FROM summary_candidates
        ORDER BY country_code, country_rank, issue_type_rank, hot_score DESC
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, (pipeline_run_id, root_limit_per_country))
            return [
                {
                    "id": row[0],
                    "issue_type": row[1],
                    "title": row[2],
                    "article_count": row[3],
                    "hot_score": float(row[4]) if row[4] is not None else None,
                    "country_code": row[5],
                    "country_name": row[6],
                }
                for row in cur.fetchall()
            ]


def find_issue_keywords(issue_id: str) -> list[str]:
    sql = """
        SELECT COALESCE(topics.name_ko, topics.name_en) AS keyword
        FROM issue_topics
        JOIN topics ON topics.id = issue_topics.topic_id
        WHERE issue_topics.issue_id = %s
        ORDER BY issue_topics.score DESC, topics.sort_order, topics.name_ko
        LIMIT 12
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, (issue_id,))
            return [row[0] for row in cur.fetchall() if row[0]]


def find_current_issue_summary_source_articles(
    issue_id: str,
    limit: int = SUMMARY_SOURCE_ARTICLE_LIMIT,
) -> list[dict[str, Any]]:
    cluster_articles = _find_issue_cluster_articles_paginated(issue_id, limit)
    if cluster_articles:
        return _expand_issue_summary_source_articles(issue_id, cluster_articles)
    summary_articles = _find_issue_summary_articles_paginated(issue_id, limit)
    return _expand_issue_summary_source_articles(issue_id, summary_articles)


def find_issue_summary_article_ids(
    issue_id: str,
    limit: int = SUMMARY_SOURCE_ARTICLE_LIMIT,
) -> list[str]:
    sql = """
        SELECT issue_summary_articles.article_id
        FROM issue_summary_articles
        WHERE issue_summary_articles.issue_id = %s
        ORDER BY issue_summary_articles.source_rank
        LIMIT %s
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, (issue_id, limit))
            return [str(row[0]) for row in cur.fetchall()]


def find_issue_summary_state(issue_id: str) -> dict[str, Any] | None:
    sql = """
        SELECT
            status,
            summary_ko,
            background_ko,
            prompt_version,
            model,
            fallback_type,
            source_article_ids_hash,
            updated_at
        FROM issue_summaries
        WHERE issue_id = %s
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, (issue_id,))
            row = cur.fetchone()
            if row is None:
                return None
            return {
                "status": row[0],
                "has_summary": bool(row[1] and str(row[1]).strip()),
                "has_background": bool(row[2] and str(row[2]).strip()),
                "prompt_version": row[3],
                "model": row[4],
                "fallback_type": row[5],
                "source_article_ids_hash": row[6],
                "updated_at": row[7],
            }


def upsert_issue_summary(
    issue_id: str,
    summary: str,
    background: str,
    prompt_version: str,
    model: str,
    source_article_ids_hash: str,
    fallback_type: str = "NORMAL",
) -> None:
    sql = """
        INSERT INTO issue_summaries (
            issue_id,
            summary_ko,
            background_ko,
            prompt_version,
            model,
            fallback_type,
            source_article_ids_hash,
            failure_reason,
            failure_detail,
            status,
            created_at,
            updated_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, NULL, NULL, 'READY', NOW(), NOW())
        ON CONFLICT (issue_id) DO UPDATE
        SET
            summary_ko = EXCLUDED.summary_ko,
            background_ko = EXCLUDED.background_ko,
            prompt_version = EXCLUDED.prompt_version,
            model = EXCLUDED.model,
            fallback_type = EXCLUDED.fallback_type,
            source_article_ids_hash = EXCLUDED.source_article_ids_hash,
            failure_reason = NULL,
            failure_detail = NULL,
            status = EXCLUDED.status,
            updated_at = NOW()
        WHERE issue_summaries.status <> 'READY'
           OR issue_summaries.summary_ko IS NULL
           OR issue_summaries.background_ko IS NULL
           OR issue_summaries.prompt_version IS DISTINCT FROM EXCLUDED.prompt_version
           OR issue_summaries.fallback_type IS DISTINCT FROM EXCLUDED.fallback_type
           OR issue_summaries.source_article_ids_hash IS DISTINCT FROM EXCLUDED.source_article_ids_hash
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                sql,
                (
                    issue_id,
                    summary,
                    background,
                    prompt_version,
                    model,
                    fallback_type,
                    source_article_ids_hash,
                ),
            )


def replace_issue_summary_articles(issue_id: str, article_ids: list[str]) -> None:
    unique_article_ids = list(dict.fromkeys(article_ids))

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM issue_summary_articles WHERE issue_id = %s",
                (issue_id,),
            )

            if not unique_article_ids:
                return

            rows = [
                (issue_id, article_id, index + 1)
                for index, article_id in enumerate(unique_article_ids)
            ]
            execute_values(
                cur,
                """
                INSERT INTO issue_summary_articles (
                    issue_id,
                    article_id,
                    source_rank,
                    created_at
                )
                VALUES %s
                """,
                rows,
                template="(%s::uuid, %s::uuid, %s, NOW())",
            )


def mark_issue_summary_failed(
    issue_id: str,
    failure_reason: str | None = None,
    failure_detail: str | None = None,
) -> None:
    sql = """
        INSERT INTO issue_summaries (
            issue_id,
            status,
            failure_reason,
            failure_detail,
            created_at,
            updated_at
        )
        VALUES (%s, 'FAILED', %s, %s, NOW(), NOW())
        ON CONFLICT (issue_id) DO UPDATE
        SET
            status = 'FAILED',
            failure_reason = EXCLUDED.failure_reason,
            failure_detail = EXCLUDED.failure_detail,
            updated_at = NOW()
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, (issue_id, failure_reason, failure_detail))


def _find_issue_summary_articles_paginated(
    issue_id: str,
    limit: int,
) -> list[dict[str, Any]]:
    return _find_paginated_source_articles(_find_issue_summary_articles, issue_id, limit)


def _find_issue_cluster_articles_paginated(
    issue_id: str,
    limit: int,
) -> list[dict[str, Any]]:
    return _find_paginated_source_articles(_find_issue_cluster_articles, issue_id, limit)


def _expand_issue_summary_source_articles(
    issue_id: str,
    source_articles: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    if not _vector_expansion_enabled():
        return source_articles
    if (
        not _vector_expansion_include_sub_issues()
        and _find_issue_type(issue_id) == "SUB"
    ):
        return source_articles

    expansion_limit = _positive_int_setting(
        settings.news_summary_vector_expansion_limit,
        50,
    )
    if expansion_limit <= 0:
        return source_articles

    expansion_articles = _find_issue_vector_expansion_articles(
        issue_id,
        expansion_limit,
        excluded_article_ids=[article["id"] for article in source_articles],
    )
    if not expansion_articles:
        return source_articles

    merged_articles = _merge_source_articles(source_articles, expansion_articles)
    logger.info(
        "[summary-repo] vector_expansion issue_id=%s base_count=%d expansion_count=%d merged_count=%d",
        issue_id,
        len(source_articles),
        len(expansion_articles),
        len(merged_articles),
    )
    return merged_articles


def _find_issue_vector_expansion_articles(
    issue_id: str,
    limit: int,
    excluded_article_ids: list[str],
) -> list[dict[str, Any]]:
    excluded_clause = ""
    params: list[Any] = [
        issue_id,
        max(
            1,
            _positive_int_setting(
                settings.news_summary_vector_expansion_lookback_days,
                3,
            ),
        ),
        limit,
    ]
    if excluded_article_ids:
        excluded_clause = "AND NOT (articles.id = ANY(%s::uuid[]))"
        params.insert(2, excluded_article_ids)

    sql = f"""
        WITH issue_vector AS (
            SELECT
                issues.embedding,
                issues.representative_country_id,
                CASE countries.iso3
                    WHEN 'KOR' THEN 'ko'
                    WHEN 'JPN' THEN 'ja'
                    WHEN 'USA' THEN 'en'
                    WHEN 'SAU' THEN 'ar'
                    ELSE NULL
                END AS representative_language_code
            FROM issues
            LEFT JOIN countries ON countries.id = issues.representative_country_id
            WHERE issues.id = %s::uuid
              AND issues.embedding IS NOT NULL
        )
        SELECT
            articles.id,
            COALESCE(
                NULLIF(BTRIM(articles.translated_title_ko), ''),
                articles.original_title
            ) AS title,
            COALESCE(
                NULLIF(articles.original_content, ''),
                NULLIF(BTRIM(articles.translated_title_ko), ''),
                articles.original_title
            ) AS content,
            articles.url,
            news_sources.name AS source_name,
            articles.published_at,
            articles.original_language,
            articles.category,
            0::double precision AS cluster_score,
            1 - (articles.embedding <=> issue_vector.embedding) AS vector_similarity
        FROM articles
        CROSS JOIN issue_vector
        JOIN news_sources ON news_sources.id = articles.source_id
        WHERE articles.embedding IS NOT NULL
          AND articles.published_at >= NOW() - (%s * INTERVAL '1 day')
          AND NULLIF(BTRIM(articles.original_title), '') IS NOT NULL
          AND (
              issue_vector.representative_country_id IS NULL
              OR EXISTS (
                  SELECT 1
                  FROM article_countries
                  WHERE article_countries.article_id = articles.id
                    AND article_countries.country_id = issue_vector.representative_country_id
              )
              OR (
                  issue_vector.representative_language_code IS NOT NULL
                  AND articles.original_language = issue_vector.representative_language_code
              )
          )
          {excluded_clause}
        ORDER BY articles.embedding <=> issue_vector.embedding
        LIMIT %s
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            ef_search = _positive_int_setting(settings.news_summary_hnsw_ef_search, 100)
            if ef_search > 0:
                cur.execute(f"SET LOCAL hnsw.ef_search = {ef_search}")
            cur.execute(sql, tuple(params))
            return _source_article_rows_to_dicts(cur.fetchall())


def _merge_source_articles(
    base_articles: list[dict[str, Any]],
    expansion_articles: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    merged_articles: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for article in [*base_articles, *expansion_articles]:
        article_id = str(article.get("id") or "").strip()
        if not article_id or article_id in seen_ids:
            continue
        seen_ids.add(article_id)
        merged_articles.append(article)
    return merged_articles


def _vector_expansion_enabled() -> bool:
    return bool(getattr(settings, "news_summary_vector_expansion_enabled", False))


def _vector_expansion_include_sub_issues() -> bool:
    return bool(
        getattr(settings, "news_summary_vector_expansion_include_sub_issues", False)
    )


def _find_issue_type(issue_id: str) -> str | None:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT issue_type FROM issues WHERE id = %s::uuid", (issue_id,))
            row = cur.fetchone()
            if row is None:
                return None
            return str(row[0])


def _positive_int_setting(value: object, fallback: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = fallback
    return max(0, parsed)


def _find_paginated_source_articles(
    finder: Any,
    issue_id: str,
    limit: int,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    page_size = min(SUMMARY_SOURCE_ARTICLE_PAGE_SIZE, limit)
    while len(rows) < limit:
        current_limit = min(page_size, limit - len(rows))
        page = finder(issue_id, current_limit, offset)
        if not page:
            break
        rows.extend(page)
        if len(page) < current_limit:
            break
        offset += len(page)
    return rows


def _find_issue_summary_articles(
    issue_id: str,
    limit: int,
    offset: int,
) -> list[dict[str, Any]]:
    sql = """
        SELECT
            articles.id,
            COALESCE(
                NULLIF(BTRIM(articles.translated_title_ko), ''),
                articles.original_title
            ) AS title,
            COALESCE(
                NULLIF(articles.original_content, ''),
                NULLIF(BTRIM(articles.translated_title_ko), ''),
                articles.original_title
            ) AS content,
            articles.url,
            news_sources.name AS source_name,
            articles.published_at,
            articles.original_language,
            articles.category,
            NULL::double precision AS cluster_score,
            CASE
                WHEN articles.embedding IS NOT NULL AND issues.embedding IS NOT NULL
                    THEN 1 - (articles.embedding <=> issues.embedding)
                ELSE NULL
            END AS vector_similarity
        FROM issue_summary_articles
        JOIN articles ON articles.id = issue_summary_articles.article_id
        JOIN issues ON issues.id = issue_summary_articles.issue_id
        JOIN news_sources ON news_sources.id = articles.source_id
        WHERE issue_summary_articles.issue_id = %s
        ORDER BY issue_summary_articles.source_rank
        LIMIT %s
        OFFSET %s
    """
    return _find_summary_source_articles(sql, issue_id, limit, offset)


def _find_issue_cluster_articles(
    issue_id: str,
    limit: int,
    offset: int,
) -> list[dict[str, Any]]:
    sql = """
        SELECT
            articles.id,
            COALESCE(
                NULLIF(BTRIM(articles.translated_title_ko), ''),
                articles.original_title
            ) AS title,
            COALESCE(
                NULLIF(articles.original_content, ''),
                NULLIF(BTRIM(articles.translated_title_ko), ''),
                articles.original_title
            ) AS content,
            articles.url,
            news_sources.name AS source_name,
            articles.published_at,
            articles.original_language,
            articles.category,
            issue_articles.cluster_score,
            CASE
                WHEN articles.embedding IS NOT NULL AND issues.embedding IS NOT NULL
                    THEN 1 - (articles.embedding <=> issues.embedding)
                ELSE NULL
            END AS vector_similarity
        FROM issue_articles
        JOIN articles ON articles.id = issue_articles.article_id
        JOIN issues ON issues.id = issue_articles.issue_id
        JOIN news_sources ON news_sources.id = articles.source_id
        WHERE issue_articles.issue_id = %s
        ORDER BY issue_articles.cluster_score DESC, articles.published_at DESC NULLS LAST
        LIMIT %s
        OFFSET %s
    """
    return _find_summary_source_articles(sql, issue_id, limit, offset)


def _find_summary_source_articles(
    sql: str,
    issue_id: str,
    limit: int,
    offset: int,
) -> list[dict[str, Any]]:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, (issue_id, limit, offset))
            return _source_article_rows_to_dicts(cur.fetchall())


def _source_article_rows_to_dicts(rows: list[tuple[Any, ...]]) -> list[dict[str, Any]]:
    return [
        {
            "id": str(row[0]),
            "title": row[1],
            "content": row[2],
            "url": row[3],
            "source_name": row[4],
            "published_at": _format_datetime(row[5]),
            "language": row[6],
            "category": row[7],
            "cluster_score": float(row[8]) if row[8] is not None else None,
            "vector_similarity": float(row[9]) if row[9] is not None else None,
        }
        for row in rows
    ]


def _format_datetime(value: datetime | None) -> str | None:
    if value is None:
        return None
    return value.isoformat()
