"""
news_sources 테이블 관리.
우리가 수집하는 4개 소스를 최초 실행 시 자동으로 upsert한다.
"""
from app.db.postgres import get_connection

# country_code → news_sources 테이블에 넣을 정보
_SOURCES: dict[str, dict] = {
    "kr": {"name": "네이버 뉴스",         "domain": "news.naver.com",     "language_code": "ko", "ingest_type": "CRAWLING"},
    "us": {"name": "CNN",                  "domain": "edition.cnn.com",     "language_code": "en", "ingest_type": "CRAWLING"},
    "jp": {"name": "야후 재팬 뉴스",       "domain": "news.yahoo.co.jp",   "language_code": "ja", "ingest_type": "CRAWLING"},
    "sa": {"name": "GNews (Saudi Arabia)", "domain": "gnews.io",            "language_code": "ar", "ingest_type": "API"},
}


def upsert_sources() -> dict[str, int]:
    """4개 뉴스 소스 upsert 후 {country_code: source_id} 매핑 반환."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            result: dict[str, int] = {}
            for country_code, info in _SOURCES.items():
                cur.execute(
                    """
                    INSERT INTO news_sources (name, domain, language_code, ingest_type)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (domain) DO UPDATE SET name = EXCLUDED.name
                    RETURNING id
                    """,
                    (info["name"], info["domain"], info["language_code"], info["ingest_type"]),
                )
                result[country_code] = cur.fetchone()[0]
            return result
