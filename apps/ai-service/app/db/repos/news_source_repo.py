"""
news_sources 테이블 관리.
수집 국가별 소스를 최초 실행 시 자동으로 upsert한다.
GNews 기반 국가는 per-country 가상 도메인(gnews.io/<iso2>)으로 구분한다.
"""
from app.db.postgres import get_connection

# country_code(lowercase ISO2) → news_sources 테이블 정보
# home_country_iso2: countries.iso2와 매핑 (NULL이면 home_country_id 미설정)
_SOURCES: dict[str, dict] = {
    "kr": {"name": "네이버 뉴스",     "domain": "news.naver.com",   "language_code": "ko", "ingest_type": "CRAWLING", "home_country_iso2": "KR"},
    "us": {"name": "CNN",              "domain": "edition.cnn.com",  "language_code": "en", "ingest_type": "CRAWLING", "home_country_iso2": "US"},
    "jp": {"name": "야후 재팬 뉴스",   "domain": "news.yahoo.co.jp", "language_code": "ja", "ingest_type": "CRAWLING", "home_country_iso2": "JP"},
    "sa": {"name": "GNews",            "domain": "gnews.io",         "language_code": "ar", "ingest_type": "API",      "home_country_iso2": "SA"},
    "cn": {"name": "GNews China",      "domain": "gnews.io/cn",      "language_code": "zh", "ingest_type": "API",      "home_country_iso2": "CN"},
    "in": {"name": "GNews India",      "domain": "gnews.io/in",      "language_code": "en", "ingest_type": "API",      "home_country_iso2": "IN"},
    "br": {"name": "GNews Brazil",     "domain": "gnews.io/br",      "language_code": "pt", "ingest_type": "API",      "home_country_iso2": "BR"},
    "au": {"name": "GNews Australia",  "domain": "gnews.io/au",      "language_code": "en", "ingest_type": "API",      "home_country_iso2": "AU"},
    "ru": {"name": "GNews Russia",     "domain": "gnews.io/ru",      "language_code": "ru", "ingest_type": "API",      "home_country_iso2": "RU"},
    "gb": {"name": "GNews UK",         "domain": "gnews.io/gb",      "language_code": "en", "ingest_type": "API",      "home_country_iso2": "GB"},
    "no": {"name": "GNews Norway",     "domain": "gnews.io/no",      "language_code": "no", "ingest_type": "API",      "home_country_iso2": "NO"},
    "eg": {"name": "GNews Egypt",      "domain": "gnews.io/eg",      "language_code": "ar", "ingest_type": "API",      "home_country_iso2": "EG"},
    "ir": {"name": "Tabnak",           "domain": "tabnak.ir",        "language_code": "fa", "ingest_type": "RSS",      "home_country_iso2": "IR"},
}


def upsert_sources() -> dict[str, int]:
    """13개국 뉴스 소스 upsert 후 {country_code: source_id} 매핑 반환."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            result: dict[str, int] = {}
            for country_code, info in _SOURCES.items():
                cur.execute(
                    """
                    INSERT INTO news_sources (name, domain, home_country_id, language_code, ingest_type)
                    VALUES (
                        %s, %s,
                        (SELECT id FROM countries WHERE iso2 = %s LIMIT 1),
                        %s, %s
                    )
                    ON CONFLICT (domain) DO UPDATE
                        SET name             = EXCLUDED.name,
                            home_country_id  = EXCLUDED.home_country_id,
                            language_code    = EXCLUDED.language_code
                    RETURNING id
                    """,
                    (
                        info["name"],
                        info["domain"],
                        info["home_country_iso2"],
                        info["language_code"],
                        info["ingest_type"],
                    ),
                )
                result[country_code] = cur.fetchone()[0]
            return result
