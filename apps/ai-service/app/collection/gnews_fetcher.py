import os
import re
import logging
import httpx
from datetime import datetime, timezone
from app.collection.models import Article

logger = logging.getLogger("ai_service")
logging.getLogger("httpx").setLevel(logging.WARNING)


class GNewsFetcher:
    def __init__(self, max_results=50):
        self.api_key = os.getenv("GNEWS_API_KEY")
        self.base_url = "https://gnews.io/api/v4/search"
        self.max_results = max_results

    def _clean_query(self, query: str) -> str:
        """GNews API 문법 오류를 방지하기 위해 특수문자를 제거합니다."""
        cleaned = re.sub(r'[^\w\s\u1100-\u11FF\uAC00-\uD7A3\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FBF\u0600-\u06FF]', ' ',
                         query)
        return " ".join(cleaned.split())

    async def fetch_by_keywords(self, keywords: list, lang: str, country: str) -> list:
        """
        GNews API를 직접 호출하여 키워드 관련 기사를 추가 수집합니다. (비동기)
        """
        if not self.api_key:
            logger.error("[GNews] API KEY가 설정되지 않았습니다.")
            return []

        # 검색어 조합 (제목에서 뽑은 키워드를 활용)
        raw_query = " ".join(keywords)
        query = self._clean_query(raw_query)
        normalized_lang = lang.lower()
        normalized_country = country.lower()
        logger.info(
            "[GNews] '%s' 키워드로 추가 보강 수집 시작 (lang: %s, country: %s)",
            query,
            normalized_lang,
            normalized_country,
        )

        params = {
            "q": query,
            "lang": normalized_lang,
            "country": normalized_country,
            "max": self.max_results,
            "apikey": self.api_key,
        }

        collected_at = datetime.now(timezone.utc)
        articles: list[Article] = []

        try:
            async with httpx.AsyncClient(timeout=15) as client:
                res = await client.get(self.base_url, params=params)

                # API 호출 에러 체크
                if res.status_code != 200:
                    logger.error(f"[GNews] API 호출 실패: {res.status_code} - {res.text}")
                    return []

                data = res.json()

                for item in data.get("articles", []):
                    articles.append(Article(
                        id=None,
                        title=item.get("title", ""),
                        content=item.get("content", ""),
                        url=item.get("url", ""),
                        category="EXTRA",  # 보강 데이터임을 표시
                        published_at=item.get("publishedAt", collected_at.isoformat()),
                        collected_at=collected_at.isoformat(),
                        source_name=item.get("source", {}).get("name", "Unknown"),
                        country=normalized_country,
                        country_code=normalized_country,
                        lang=normalized_lang
                    ))

            logger.info(f"[GNews] '{query}' 관련 기사 {len(articles)}건 추가 수집 완료")
            return articles

        except Exception as e:
            logger.error(f"[GNews] 수집 중 에러 발생: {e}")
            return []
