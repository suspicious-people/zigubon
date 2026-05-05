"""articles 테이블 — 수집 기사 저장."""
import logging
from app.collection.models import Article
from app.db.postgres import get_connection

logger = logging.getLogger("ai_service")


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

    saved = 0
    with get_connection() as conn:
        with conn.cursor() as cur:
            for article in articles:
                source_id = source_id_map.get(article.country_code)
                if source_id is None:
                    logger.warning("[article_repo] source_id 없음: %s", article.country_code)
                    continue

                cur.execute(
                    """
                    INSERT INTO articles (
                        source_id, url, category,
                        original_language, original_title, original_content,
                        published_at, collected_at, processing_status
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'RAW')
                    ON CONFLICT (url) DO NOTHING
                    """,
                    (
                        source_id,
                        article.url,
                        article.category,
                        article.lang,
                        article.title,
                        article.content,
                        article.published_at,
                        article.collected_at,
                    ),
                )
                saved += cur.rowcount

    return saved
