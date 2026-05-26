"""Tabnak + KhabarOnline RSS로 이란 페르시아어 뉴스 수집"""
import asyncio
import logging
from datetime import datetime, timezone

import feedparser

from app.collection.models import Article

logger = logging.getLogger("ai_service")

_TABNAK_FEEDS = [
    ("Politics",     "https://www.tabnak.ir/fa/rss/24"),
    ("Economy",      "https://www.tabnak.ir/fa/rss/6"),
    ("Sports",       "https://www.tabnak.ir/fa/rss/2"),
    ("Society",      "https://www.tabnak.ir/fa/rss/3"),
    ("International","https://www.tabnak.ir/fa/rss/17"),
    ("Technology",   "https://www.tabnak.ir/fa/rss/26"),
]

_KHABARONLINE_FEED = ("General", "https://www.khabaronline.ir/rss", "KhabarOnline")


def _parse_published(entry, fallback: datetime) -> datetime:
    if hasattr(entry, "published_parsed") and entry.published_parsed:
        try:
            return datetime(*entry.published_parsed[:6], tzinfo=timezone.utc)
        except Exception:
            pass
    return fallback


async def _fetch_feed(category: str, url: str, source_name: str, collected_at: datetime) -> list[Article]:
    try:
        feed = await asyncio.to_thread(feedparser.parse, url)
        articles = []
        for entry in feed.entries:
            article_url = entry.get("link", "")
            if not article_url:
                continue
            title = entry.get("title", "") or ""
            content = entry.get("summary", "") or entry.get("description", "") or ""
            articles.append(Article(
                id=None,
                title=title,
                content=content,
                url=article_url,
                category=category,
                published_at=_parse_published(entry, collected_at),
                collected_at=collected_at,
                source_name=source_name,
                country="이란",
                country_code="ir",
                lang="fa",
            ))
        logger.info("[iran] %s(%s) %d건", source_name, category, len(articles))
        return articles
    except Exception as e:
        logger.warning("[iran] %s %s 수집 실패: %s", source_name, category, e)
        return []


async def fetch_iran_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)

    tasks = [
        _fetch_feed(cat, url, "Tabnak", collected_at)
        for cat, url in _TABNAK_FEEDS
    ]
    cat, url, src = _KHABARONLINE_FEED
    tasks.append(_fetch_feed(cat, url, src, collected_at))

    results = await asyncio.gather(*tasks, return_exceptions=True)

    articles: list[Article] = []
    seen_urls: set[str] = set()
    for res in results:
        if isinstance(res, Exception):
            continue
        for a in res:
            if a.url not in seen_urls:
                seen_urls.add(a.url)
                articles.append(a)

    logger.info("[iran] 완료: 총 %d건", len(articles))
    return articles
