"""GNews API로 오스트레일리아 영어 뉴스 수집"""
import asyncio
import logging
from datetime import datetime, timezone

import httpx

from app.collection.models import Article
from app.core.config import settings

logger = logging.getLogger("ai_service")

_GNEWS_URL = "https://gnews.io/api/v4/top-headlines"
_TOPICS = ["nation", "business", "technology", "sports", "science", "health"]

_GNEWS_SEARCH_TOPICS = [
    ("Politics",     "Australia politics parliament Labor Liberal"),
    ("Economy",      "Australia economy RBA inflation interest"),
    ("Technology",   "Australia technology AI innovation"),
    ("Health",       "Australia health Medicare hospital"),
    ("Environment",  "Australia climate environment reef"),
    ("Crime",        "Australia crime police"),
    ("Immigration",  "Australia immigration visa asylum"),
    ("Education",    "Australia university education"),
    ("Defence",      "Australia defence military security"),
    ("Housing",      "Australia housing property mortgage"),
]


async def _fetch_gnews_search(collected_at: datetime) -> list[Article]:
    from app.collection.gnews_fetcher import GNewsFetcher
    fetcher = GNewsFetcher(max_results=10)

    async def _fetch_one(category: str, keyword: str) -> list[Article]:
        try:
            raw = await fetcher.fetch_by_keywords(keywords=[keyword], lang="en", country="au")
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
                    country="오스트레일리아",
                    country_code="au",
                    lang="en",
                ))
            return result
        except Exception as e:
            logger.warning("[australia] GNews search 실패 (%s): %s", category, e)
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

    logger.info("[australia] GNews search 보강 완료: %d건", len(articles))
    return articles


async def fetch_australia_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)
    articles: list[Article] = []
    seen_urls: set[str] = set()

    async with httpx.AsyncClient(timeout=10) as client:
        for topic in _TOPICS:
            params = {
                "lang":    "en",
                "country": "au",
                "topic":   topic,
                "max":     100,
                "apikey":  settings.gnews_api_key,
            }
            try:
                res = await client.get(_GNEWS_URL, params=params)
                res.raise_for_status()
                data = res.json()
            except Exception as e:
                logger.warning("[australia] topic=%s 수집 실패: %s", topic, e)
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
                    country="오스트레일리아",
                    country_code="au",
                    lang="en",
                ))

    search_articles = await _fetch_gnews_search(collected_at)
    for a in search_articles:
        if a.url not in seen_urls:
            seen_urls.add(a.url)
            articles.append(a)

    logger.info("[australia] 완료: top-headlines+search 총 %d건", len(articles))
    return articles
