"""
GNews API로 사우디아라비아 아랍어 뉴스 수집

왜 GNews API를 쓰나:
  알자지라(aljazeera.net)는 robots.txt에서 크롤링을 금지하고 기술적으로도 봇을 차단함.
  GNews는 80,000개 언론사 기사를 합법적으로 제공하는 API 서비스.
  기업용 플랜 체험판 사용 중 (실시간, 카테고리 지원).

country_code = "sa" (ISO 3166-1 사우디아라비아)
  "ar"은 ISO 639-1 언어코드라서 국가코드로 쓰면 안 됨.

카테고리 변경:
  _TOPICS 리스트만 수정하면 수집 카테고리를 바꿀 수 있다.
  GNews 지원 topic: general, world, nation, business, technology,
                    entertainment, sports, science, health
"""
import asyncio
import logging
from datetime import datetime, timezone

import httpx

from app.collection.models import Article
from app.core.config import settings

logger = logging.getLogger("ai_service")

_GNEWS_URL = "https://gnews.io/api/v4/top-headlines"

# 수집할 카테고리 목록 — 변경 시 여기만 수정
# world(국제) 제외: 글로벌 이슈가 섞여 아랍 고유 이슈 구분이 흐려지는 문제 방지
# general 제외: 분류 미지정 기사 집합으로 주제 다양성이 극단적으로 높아 잡탕 클러스터 원인
_TOPICS = [
    "nation",
    "business",
    "technology",
    "sports",
    "science",
    "health",
]

_GNEWS_SEARCH_TOPICS = [
    ("Politics",     "السياسة السعودية الحكومة مجلس الوزراء"),
    ("Economy",      "الاقتصاد السعودي أرامكو النفط الميزانية"),
    ("Technology",   "التقنية السعودية الذكاء الاصطناعي نيوم"),
    ("Health",       "الصحة السعودية المستشفى الرعاية الطبية"),
    ("Sports",       "الرياضة السعودية كرة القدم الدوري"),
    ("Environment",  "البيئة المناخ الطاقة المتجددة السعودية"),
    ("Foreign",      "السياسة الخارجية السعودية العلاقات الدولية"),
    ("Society",      "المجتمع السعودي الإصلاحات رؤية 2030"),
]


async def _fetch_gnews_search(collected_at: datetime) -> list[Article]:
    from app.collection.gnews_fetcher import GNewsFetcher
    fetcher = GNewsFetcher(max_results=10)

    async def _fetch_one(category: str, keyword: str) -> list[Article]:
        try:
            raw = await fetcher.fetch_by_keywords(keywords=[keyword], lang="ar", country="sa")
            result = []
            for a in raw:
                if not a.url:
                    continue
                result.append(Article(
                    id=None,
                    title=a.title,
                    content=a.content,
                    url=a.url,
                    category=category,
                    published_at=a.published_at if isinstance(a.published_at, datetime) else collected_at,
                    collected_at=collected_at,
                    source_name=a.source_name,
                    country="사우디아라비아",
                    country_code="sa",
                    lang="ar",
                ))
            return result
        except Exception as e:
            logger.warning("[arab] GNews search 실패 (%s): %s", category, e)
            return []

    results = await asyncio.gather(
        *[_fetch_one(cat, kw) for cat, kw in _GNEWS_SEARCH_TOPICS],
        return_exceptions=True,
    )

    articles: list[Article] = []
    seen_urls: set[str] = set()
    for res in results:
        if isinstance(res, Exception):
            continue
        for a in res:
            if a.url not in seen_urls:
                seen_urls.add(a.url)
                articles.append(a)

    logger.info("[arab] GNews search 보강 완료: %d건", len(articles))
    return articles


async def fetch_arab_articles() -> list[Article]:
    """GNews API로 카테고리별 사우디아라비아 아랍어 뉴스 수집 후 Article 리스트 반환"""
    collected_at = datetime.now(timezone.utc)
    articles: list[Article] = []
    seen_urls: set[str] = set()

    async with httpx.AsyncClient(timeout=10) as client:
        for topic in _TOPICS:
            params = {
                "lang":    "ar",
                "country": "sa",
                "topic":   topic,
                "max":     100,
                "apikey":  settings.gnews_api_key,
            }
            try:
                res = await client.get(_GNEWS_URL, params=params)
                res.raise_for_status()
                data = res.json()
            except Exception as e:
                logger.warning("[arab] topic=%s 수집 실패: %s", topic, e)
                await asyncio.sleep(1)
                continue

            await asyncio.sleep(1)
            for item in data.get("articles", []):
                url = item.get("url", "")
                if not url or url in seen_urls:
                    continue
                seen_urls.add(url)
                articles.append(Article(
                    title=item.get("title") or "",
                    content=item.get("content") or "",
                    url=url,
                    category=topic,
                    published_at=item.get("publishedAt", collected_at),
                    collected_at=collected_at,
                    source_name=item.get("source", {}).get("name", ""),
                    country="사우디아라비아",
                    country_code="sa",
                    lang="ar",
                ))

    search_articles = await _fetch_gnews_search(collected_at)
    for a in search_articles:
        if a.url not in seen_urls:
            seen_urls.add(a.url)
            articles.append(a)

    logger.info("[arab] 완료: top-headlines+search 총 %d건", len(articles))
    return articles
