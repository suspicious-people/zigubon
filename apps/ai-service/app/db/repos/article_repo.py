"""articles 테이블 — 수집 기사 저장."""
import logging
import re

from app.collection.models import Article
from app.core.config import settings
from app.db.postgres import get_connection
from psycopg2.extras import execute_values
logger = logging.getLogger("ai_service")

TITLE_TRANSLATION_PENDING = "PENDING"
TITLE_TRANSLATION_PROCESSING = "PROCESSING"
TITLE_TRANSLATION_COMPLETED = "COMPLETED"
TITLE_TRANSLATION_FAILED = "FAILED"
TITLE_TRANSLATION_SKIPPED = "SKIPPED"
TITLE_TRANSLATION_FAILED_REASON = "TITLE_TRANSLATION_FAILED"
TITLE_TRANSLATION_FAILED_DETAIL = (
    "Title translation did not return a valid Korean title."
)
HANGUL_PATTERN = re.compile(r"[가-힣]")


def bulk_insert_articles(
    articles: list[Article],
    source_id_map: dict[str, int],
) -> int:
    """
    기사 일괄 저장. 중복 URL은 skip (ON CONFLICT DO NOTHING).
    실제로 저장된 건수 반환.
    """
    if not articles:
        return 0

    translated_title_map = _translate_article_titles(articles)
    saved = 0
    with get_connection() as conn:
        with conn.cursor() as cur:
            for index, article in enumerate(articles):
                source_id = source_id_map.get(article.country_code)
                if source_id is None:
                    logger.warning("[article_repo] source_id 없음: %s", article.country_code)
                    continue

                translated_title_ko = translated_title_map.get(index)
                (
                    title_translation_status,
                    title_translation_failure_reason,
                    title_translation_failure_detail,
                    title_translation_updated_at,
                ) = _title_translation_metadata(article, translated_title_ko)
                cur.execute(
                    """
                    INSERT INTO articles (
                        source_id, url, category,
                        original_language, original_title, translated_title_ko,
                        original_content,
                        published_at, collected_at,
                        title_translation_status,
                        title_translation_failure_reason,
                        title_translation_failure_detail,
                        title_translation_updated_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (url) DO NOTHING
                    """,
                    (
                        source_id,
                        article.url,
                        article.category,
                        article.lang,
                        article.title,
                        translated_title_ko,
                        article.content,
                        article.published_at,
                        article.collected_at,
                        title_translation_status,
                        title_translation_failure_reason,
                        title_translation_failure_detail,
                        title_translation_updated_at,
                    ),
                )
                saved += cur.rowcount
                if cur.rowcount == 0 and translated_title_ko:
                    cur.execute(
                        """
                        UPDATE articles
                        SET translated_title_ko = %s,
                            title_translation_status = 'COMPLETED',
                            title_translation_failure_reason = NULL,
                            title_translation_failure_detail = NULL,
                            title_translation_updated_at = NOW(),
                            updated_at = NOW()
                        WHERE url = %s
                          AND (
                              COALESCE(title_translation_status, 'PENDING') <> 'COMPLETED'
                              OR NULLIF(BTRIM(translated_title_ko), '') IS NULL
                          )
                        """,
                        (translated_title_ko, article.url),
                    )

    return saved


def find_existing_article_urls(urls: list[str]) -> set[str]:
    """Return URLs that already exist in articles."""
    unique_urls = list(dict.fromkeys(url for url in urls if url))
    if not unique_urls:
        return set()

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT url FROM articles WHERE url = ANY(%s)",
                (unique_urls,),
            )
            return {row[0] for row in cur.fetchall()}


def find_urls_missing_embeddings(urls: list[str]) -> set[str]:
    """Return existing article URLs whose embedding is still missing."""
    unique_urls = list(dict.fromkeys(url for url in urls if url))
    if not unique_urls:
        return set()

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT url
                FROM articles
                WHERE url = ANY(%s)
                  AND embedding IS NULL
                """,
                (unique_urls,),
            )
            return {row[0] for row in cur.fetchall()}


def get_raw_articles_for_clustering(conn):
    """
    최근 24시간 내 수집된 기사를 클러스터링 대상으로 반환.
    collected_at 기준 사용 (published_at은 언론사 제공값으로 신뢰도 낮음).
    embedding 컬럼도 함께 로드해 클러스터링 시 재사용.
    """
    query = """
        SELECT a.id,
               a.original_title,
               a.original_content,
               a.url,
               a.category,
               a.published_at,
               a.collected_at,
               a.source_id,
               a.original_language,
               a.embedding,
               ns.name AS source_name
        FROM articles a
        LEFT JOIN news_sources ns ON a.source_id = ns.id
        WHERE a.collected_at >= NOW() - INTERVAL '24 hours'
        ORDER BY a.published_at DESC
    """

    with conn.cursor() as cur:
        cur.execute(query)
        rows = cur.fetchall()

    articles_data = [
        {
            "id": row[0],
            "title": row[1],
            "content": row[2],
            "url": row[3],
            "category": row[4],
            "published_at": row[5],
            "collected_at": row[6],
            "source_id": row[7],
            "lang": row[8],
            "embedding": row[9],
            "source_name": row[10] or "",
        }
        for row in rows
    ]

    cached = sum(1 for d in articles_data if d["embedding"] is not None)
    logger.info("[article_repo] 최근 24시간 기사 %d건 로드 완료 (임베딩 캐시: %d건)", len(articles_data), cached)
    return articles_data


def get_new_articles_for_incremental(conn):
    """
    증분 클러스터링용: issue_articles에 아직 매핑되지 않은 최근 48시간 기사 반환.
    news_sources.home_country_id → countries.iso2 JOIN으로 country_code 포함.
    영어/아랍어처럼 여러 국가가 동일 언어를 쓰는 경우를 올바르게 구분하기 위함.
    """
    query = """
        SELECT a.id,
               a.original_title,
               a.original_content,
               a.url,
               a.category,
               a.published_at,
               a.collected_at,
               a.source_id,
               a.original_language,
               a.embedding,
               ns.name AS source_name,
               LOWER(c.iso2) AS country_code
        FROM articles a
        LEFT JOIN news_sources ns ON a.source_id = ns.id
        LEFT JOIN countries c ON ns.home_country_id = c.id
        WHERE a.collected_at >= NOW() - INTERVAL '48 hours'
          AND NOT EXISTS (
              SELECT 1 FROM issue_articles ia WHERE ia.article_id = a.id
          )
        ORDER BY a.published_at DESC
    """
    with conn.cursor() as cur:
        cur.execute(query)
        rows = cur.fetchall()

    articles_data = [
        {
            "id": row[0], "title": row[1], "content": row[2], "url": row[3],
            "category": row[4], "published_at": row[5], "collected_at": row[6],
            "source_id": row[7], "lang": row[8], "embedding": row[9],
            "source_name": row[10] or "",
            # country_code가 NULL이면 lang을 fallback으로 사용 (구 데이터 호환)
            "country_code": row[11] or row[8],
        }
        for row in rows
    ]
    cached = sum(1 for d in articles_data if d["embedding"] is not None)
    logger.info("[article_repo] 증분용 미처리 기사 %d건 (임베딩 캐시: %d건)", len(articles_data), cached)
    return articles_data


def save_article_embeddings_by_url(articles: list, embeddings) -> int:
    """URL 기준으로 embedding IS NULL인 기사만 임베딩 저장."""
    if not articles:
        return 0
    data = [(embeddings[i].tolist(), art.url) for i, art in enumerate(articles)]
    with get_connection() as conn:
        with conn.cursor() as cur:
            execute_values(
                cur,
                """
                UPDATE articles SET embedding = v.emb::vector
                FROM (VALUES %s) AS v(emb, url)
                WHERE articles.url = v.url AND articles.embedding IS NULL
                """,
                data,
            )
            updated = cur.rowcount
        conn.commit()
    logger.info("[article_repo] 임베딩 저장: %d건", updated)
    return updated


def get_articles_by_issue_id(conn, issue_id: str):
    with conn.cursor() as cur:
        query = """
                SELECT a.id,
                       a.original_title    as title,
                       a.original_content  as content,
                       a.published_at,
                       a.collected_at,
                       a.original_language as lang,
                       a.embedding,
                       ia.cluster_score
                FROM articles a
                         JOIN issue_articles ia ON a.id = ia.article_id
                WHERE ia.issue_id = %s::uuid
                ORDER BY ia.cluster_score DESC, a.published_at ASC NULLS LAST
                """
        cur.execute(query, (issue_id,))
        columns = [desc[0] for desc in cur.description]

        # 결과를 가져올 때 embedding 문자열('[0.1, 0.2, ...]')을 리스트로 파싱
        results = []
        for row in cur.fetchall():
            d = dict(zip(columns, row))
            if isinstance(d['embedding'], str):
                d['embedding'] = [float(x) for x in d['embedding'].strip('[]').split(',')]
            results.append(d)

        return results


def save_extra_articles_to_db(cur, articles: list[Article], country_id: int, category: str):
    """
    보강 수집된 기사들을 DB에 저장하고, 생성/조회된 article_id 리스트를 반환합니다.
    """
    if not articles:
        return []

    cur.execute("SELECT id FROM news_sources WHERE name = 'GNews' LIMIT 1")
    res = cur.fetchone()

    if res:
        gnews_source_id = res[0]
    else:
        # DB에 없다면 새로 만들거나, 시스템 공통 source_id를 사용하는 로직
        logger.warning("[save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.")
        gnews_source_id = 1

    # 1. 기사 정보 추출 및 스키마 매핑
    # 여기서는 보강 기사를 구분하기 위해 카테고리를 'EXTRA'로 지정합니다.
    translated_title_map = _translate_article_titles(articles)
    insert_data = []
    for index, article in enumerate(articles):
        translated_title_ko = translated_title_map.get(index)
        insert_data.append(
            (
                article.url,
                category,
                article.lang,
                article.title,
                translated_title_ko,
                article.content,
                article.published_at,
                article.collected_at,
                gnews_source_id,
                *_title_translation_metadata(article, translated_title_ko),
            )
        )

    # 2. Bulk Upsert 수행 (스키마 컬럼명: original_title, original_content 반영)
    # RETURNING id를 통해 생성된 UUID 확보
    query = """
            INSERT INTO articles (url, category, original_language, \
                                  original_title, translated_title_ko, original_content, \
                                  published_at, collected_at, source_id, \
                                  title_translation_status, title_translation_failure_reason, \
                                  title_translation_failure_detail, title_translation_updated_at)
            VALUES %s ON CONFLICT (url) DO \
            UPDATE \
                SET collected_at = EXCLUDED.collected_at, \
                    translated_title_ko = CASE \
                        WHEN EXCLUDED.translated_title_ko IS NOT NULL \
                         AND ( \
                            COALESCE(articles.title_translation_status, 'PENDING') <> 'COMPLETED' \
                            OR NULLIF(BTRIM(articles.translated_title_ko), '') IS NULL \
                         ) THEN EXCLUDED.translated_title_ko \
                        ELSE articles.translated_title_ko \
                    END, \
                    title_translation_status = CASE \
                        WHEN EXCLUDED.translated_title_ko IS NOT NULL \
                         AND ( \
                            COALESCE(articles.title_translation_status, 'PENDING') <> 'COMPLETED' \
                            OR NULLIF(BTRIM(articles.translated_title_ko), '') IS NULL \
                         ) THEN 'COMPLETED' \
                        ELSE articles.title_translation_status \
                    END, \
                    title_translation_failure_reason = CASE \
                        WHEN EXCLUDED.translated_title_ko IS NOT NULL \
                         AND ( \
                            COALESCE(articles.title_translation_status, 'PENDING') <> 'COMPLETED' \
                            OR NULLIF(BTRIM(articles.translated_title_ko), '') IS NULL \
                         ) THEN NULL \
                        ELSE articles.title_translation_failure_reason \
                    END, \
                    title_translation_failure_detail = CASE \
                        WHEN EXCLUDED.translated_title_ko IS NOT NULL \
                         AND ( \
                            COALESCE(articles.title_translation_status, 'PENDING') <> 'COMPLETED' \
                            OR NULLIF(BTRIM(articles.translated_title_ko), '') IS NULL \
                         ) THEN NULL \
                        ELSE articles.title_translation_failure_detail \
                    END, \
                    title_translation_updated_at = CASE \
                        WHEN EXCLUDED.translated_title_ko IS NOT NULL \
                         AND ( \
                            COALESCE(articles.title_translation_status, 'PENDING') <> 'COMPLETED' \
                            OR NULLIF(BTRIM(articles.translated_title_ko), '') IS NULL \
                         ) THEN NOW() \
                        ELSE articles.title_translation_updated_at \
                    END, \
                    updated_at = CASE \
                        WHEN EXCLUDED.translated_title_ko IS NOT NULL \
                         AND ( \
                            COALESCE(articles.title_translation_status, 'PENDING') <> 'COMPLETED' \
                            OR NULLIF(BTRIM(articles.translated_title_ko), '') IS NULL \
                         ) THEN NOW() \
                        ELSE articles.updated_at \
                    END \
                RETURNING id; \
            """

    execute_values(cur, query, insert_data)
    article_ids = [row[0] for row in cur.fetchall()]

    # 3. article_countries 매핑
    # 이 기사가 어느 국가 검색을 통해 들어왔는지 정보를 저장합니다.
    mapping_data = [(str(aid), country_id) for aid in article_ids]
    execute_values(
        cur,
        "INSERT INTO article_countries (article_id, country_id) VALUES %s ON CONFLICT DO NOTHING",
        mapping_data
    )

    return article_ids


def find_articles_missing_translated_titles(
    limit: int = 500,
    retry_failed: bool | None = None,
) -> list[dict[str, object]]:
    should_retry_failed = (
        settings.article_title_translation_retry_failed
        if retry_failed is None
        else retry_failed
    )
    processing_timeout_minutes = max(
        0,
        settings.article_title_translation_processing_timeout_minutes,
    )
    query = """
        SELECT id,
               original_title,
               original_language
        FROM articles
        WHERE NULLIF(BTRIM(translated_title_ko), '') IS NULL
          AND (
              COALESCE(title_translation_status, 'PENDING') = 'PENDING'
              OR (
                  %s
                  AND COALESCE(title_translation_status, 'PENDING') IN ('FAILED', 'SKIPPED')
              )
              OR (
                  %s > 0
                  AND COALESCE(title_translation_status, 'PENDING') = 'PROCESSING'
                  AND COALESCE(
                      title_translation_updated_at,
                      updated_at,
                      created_at,
                      TIMESTAMPTZ 'epoch'
                  ) < NOW() - (%s * INTERVAL '1 minute')
              )
          )
          AND NULLIF(BTRIM(original_title), '') IS NOT NULL
          AND COALESCE(LOWER(original_language), '') <> 'ko'
          AND original_title !~ '[가-힣]'
        ORDER BY collected_at DESC, created_at DESC
        LIMIT %s
    """
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                query,
                (
                    should_retry_failed,
                    processing_timeout_minutes,
                    processing_timeout_minutes,
                    limit,
                ),
            )
            return [
                {
                    "id": str(row[0]),
                    "title": row[1],
                    "language": row[2],
                }
                for row in cur.fetchall()
            ]


def find_article_title_translation_state(article_id: str) -> dict[str, object] | None:
    query = """
        SELECT id,
               original_title,
               original_language,
               translated_title_ko,
               COALESCE(title_translation_status, 'PENDING') AS title_translation_status
        FROM articles
        WHERE id = %s::uuid
    """
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(query, (article_id,))
            row = cur.fetchone()
            if row is None:
                return None
            return {
                "id": str(row[0]),
                "title": row[1],
                "language": row[2],
                "translated_title_ko": row[3],
                "status": row[4],
            }


def transition_article_title_translation_to_processing(
    article_id: str,
    retry_failed: bool = False,
) -> dict[str, object] | None:
    processing_timeout_minutes = max(
        0,
        settings.article_title_translation_processing_timeout_minutes,
    )
    query = """
        WITH candidate AS (
            SELECT id,
                   original_title,
                   original_language,
                   COALESCE(title_translation_status, 'PENDING') AS previous_status
            FROM articles
            WHERE id = %s::uuid
              AND NULLIF(BTRIM(translated_title_ko), '') IS NULL
              AND NULLIF(BTRIM(original_title), '') IS NOT NULL
              AND COALESCE(LOWER(original_language), '') <> 'ko'
              AND original_title !~ '[가-힣]'
              AND (
                  COALESCE(title_translation_status, 'PENDING') = 'PENDING'
                  OR (
                      %s
                      AND COALESCE(title_translation_status, 'PENDING') IN ('FAILED', 'SKIPPED')
                  )
                  OR (
                      %s > 0
                      AND COALESCE(title_translation_status, 'PENDING') = 'PROCESSING'
                      AND COALESCE(
                          title_translation_updated_at,
                          updated_at,
                          created_at,
                          TIMESTAMPTZ 'epoch'
                      ) < NOW() - (%s * INTERVAL '1 minute')
                  )
              )
            FOR UPDATE
        )
        UPDATE articles AS a
        SET title_translation_status = 'PROCESSING',
            title_translation_failure_reason = NULL,
            title_translation_failure_detail = NULL,
            title_translation_updated_at = NOW(),
            updated_at = NOW()
        FROM candidate
        WHERE a.id = candidate.id
        RETURNING a.id,
                  candidate.original_title,
                  candidate.original_language,
                  candidate.previous_status,
                  a.title_translation_status
    """
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                query,
                (
                    article_id,
                    retry_failed,
                    processing_timeout_minutes,
                    processing_timeout_minutes,
                ),
            )
            row = cur.fetchone()
            if row is None:
                return None
            return {
                "id": str(row[0]),
                "title": row[1],
                "language": row[2],
                "previous_status": row[3],
                "status": row[4],
            }


def update_article_translated_titles(translations: dict[str, str]) -> int:
    rows = [
        (article_id, translated_title)
        for article_id, translated_title in translations.items()
        if article_id and translated_title
    ]
    if not rows:
        return 0

    query = """
        UPDATE articles AS a
        SET translated_title_ko = v.translated_title_ko,
            title_translation_status = 'COMPLETED',
            title_translation_failure_reason = NULL,
            title_translation_failure_detail = NULL,
            title_translation_updated_at = NOW(),
            updated_at = NOW()
        FROM (VALUES %s) AS v(id, translated_title_ko)
        WHERE a.id = v.id::uuid
          AND (
              COALESCE(a.title_translation_status, 'PENDING') <> 'COMPLETED'
              OR NULLIF(BTRIM(a.translated_title_ko), '') IS NULL
          )
    """
    with get_connection() as conn:
        with conn.cursor() as cur:
            execute_values(
                cur,
                query,
                rows,
                template="(%s, %s)",
                page_size=len(rows),
            )
            return cur.rowcount


def mark_article_title_translation_failures(
    article_ids: list[str],
    detail: str = TITLE_TRANSLATION_FAILED_DETAIL,
) -> int:
    rows = [
        (article_id, TITLE_TRANSLATION_FAILED_REASON, detail)
        for article_id in article_ids
        if article_id
    ]
    if not rows:
        return 0

    query = """
        UPDATE articles AS a
        SET title_translation_status = 'FAILED',
            title_translation_failure_reason = v.failure_reason,
            title_translation_failure_detail = v.failure_detail,
            title_translation_updated_at = NOW(),
            updated_at = NOW()
        FROM (VALUES %s) AS v(id, failure_reason, failure_detail)
        WHERE a.id = v.id::uuid
          AND COALESCE(a.title_translation_status, 'PENDING') <> 'COMPLETED'
          AND NULLIF(BTRIM(a.translated_title_ko), '') IS NULL
    """
    with get_connection() as conn:
        with conn.cursor() as cur:
            execute_values(
                cur,
                query,
                rows,
                template="(%s, %s, %s)",
                page_size=len(rows),
            )
            return cur.rowcount


def _translate_article_titles(articles: list[Article]) -> dict[int, str]:
    pending_count = sum(1 for article in articles if _needs_title_translation(article))
    if pending_count:
        logger.info(
            "[article_repo] skipped inline title translation reason=ingestion_ai_disabled pending=%d total=%d",
            pending_count,
            len(articles),
        )
    return {}


def _title_translation_metadata(
    article: Article,
    translated_title_ko: str | None,
) -> tuple[str, str | None, str | None, object | None]:
    if not _needs_title_translation(article):
        return (
            TITLE_TRANSLATION_SKIPPED,
            None,
            None,
            article.collected_at,
        )
    if translated_title_ko:
        return (
            TITLE_TRANSLATION_COMPLETED,
            None,
            None,
            article.collected_at,
        )
    return (
        TITLE_TRANSLATION_PENDING,
        None,
        None,
        None,
    )


def _needs_title_translation(article: Article) -> bool:
    title = str(article.title or "").strip()
    if not title or HANGUL_PATTERN.search(title):
        return False
    return str(article.lang or "").strip().lower() != "ko"
