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
                continue

            for item in data.get("articles", []):
                url = item.get("url", "")
                if not url or url in seen_urls:
                    continue
                seen_urls.add(url)
                articles.append(Article(
                    title=item.get("title", ""),
                    content=item.get("content", ""),
                    url=url,
                    category=topic,
                    published_at=item.get("publishedAt", collected_at),
                    collected_at=collected_at,
                    source_name=item.get("source", {}).get("name", ""),
                    country="사우디아라비아",
                    country_code="sa",
                    lang="ar",
                ))

    logger.info("[arab] 완료: %d건 (%d개 카테고리)", len(articles), len(_TOPICS))
    return articles
