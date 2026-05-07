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


def get_raw_articles_for_clustering(conn, limit=2000):
    """
    상태가 'RAW'인 모든 기사를 최신순으로 가져옵니다.
    시간 제한을 두지 않아 데이터가 쌓일 때까지 유연하게 대기할 수 있습니다.
    """

    query = """
            SELECT id, \
                   original_title, \
                   original_content, \
                   url,
                   category, \
                   published_at, \
                   collected_at,
                   source_id, \
                   original_language
            FROM articles
            WHERE processing_status = 'RAW'
            ORDER BY published_at DESC
                LIMIT %s \
            """

    articles_data = []
    with conn.cursor() as cur:
        cur.execute(query, (limit,))
        rows = cur.fetchall()

        for row in rows:
            articles_data.append({
                "id": row[0],
                "title": row[1],
                "content": row[2],
                "url": row[3],
                "category": row[4],
                "published_at": row[5],
                "collected_at": row[6],
                "source_id": row[7],
                "lang": row[8]
            })

    logger.info("[article_repo] RAW 기사 %d건 로드 완료", len(articles_data))
    return articles_data


def get_articles_by_issue_id(conn, issue_id: str):
    with conn.cursor() as cur:
        query = """
                SELECT id, \
                       original_title    as title, \
                       original_content  as content, \
                       published_at, \
                       collected_at, \
                       original_language as lang, \
                       embedding -- 형변환 제거하고 그대로 가져오기
                FROM articles
                WHERE issue_id = %s::uuid 
              AND processing_status = 'CLUSTERED'
                ORDER BY published_at ASC NULLS LAST \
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