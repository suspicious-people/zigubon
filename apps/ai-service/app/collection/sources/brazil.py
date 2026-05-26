"""GNews API로 브라질 포르투갈어 뉴스 수집"""
import asyncio
import logging
from datetime import datetime, timezone

import httpx

from app.collection.models import Article
from app.core.config import settings

logger = logging.getLogger("ai_service")

_GNEWS_URL = "https://gnews.io/api/v4/top-headlines"
_TOPICS = ["nation", "business", "technology", "sports", "science", "health"]


async def fetch_brazil_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)
    articles: list[Article] = []
    seen_urls: set[str] = set()

    async with httpx.AsyncClient(timeout=10) as client:
        for topic in _TOPICS:
            params = {
                "lang":    "pt",
                "country": "br",
                "topic":   topic,
                "max":     100,
                "apikey":  settings.gnews_api_key,
            }
            try:
                res = await client.get(_GNEWS_URL, params=params)
                res.raise_for_status()
                data = res.json()
            except Exception as e:
                logger.warning("[brazil] topic=%s 수집 실패: %s", topic, e)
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
                    country="브라질",
                    country_code="br",
                    lang="pt",
                ))

    logger.info("[brazil] 완료: %d건 (%d개 카테고리)", len(articles), len(_TOPICS))
    return articles
