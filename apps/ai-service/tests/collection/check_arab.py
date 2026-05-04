"""
아랍 수집기 실제 API 샘플 출력 스크립트

실행: VS Code ▶ 버튼 또는
      /c/Users/SSAFY/miniforge3/python.exe tests/collection/check_arab.py

GNews API를 실제로 호출해서 general 카테고리 3건의 전체 컬럼을 출력한다.
※ API 호출이라 수초 내 완료됩니다.
"""
import asyncio
import sys
import os

_AI_SERVICE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, _AI_SERVICE_DIR)
from dotenv import load_dotenv
load_dotenv(os.path.join(_AI_SERVICE_DIR, ".env"))

from datetime import datetime, timezone
import httpx

from app.collection.models import Article
from app.core.config import settings

SAMPLE_COUNT = 3
SEP = "─" * 65


def _print_article(i: int, a: Article):
    pub_eq_col = a.published_at == a.collected_at
    print(f"\n[{i}] {a.category} | {a.title}")
    print(SEP)
    print(f"  url          : {a.url}")
    print(f"  source_name  : {a.source_name or '(없음) ⚠️'}")
    print(f"  published_at : {a.published_at}{' ⚠️  collected_at과 동일!' if pub_eq_col else ' ✅'}")
    print(f"  collected_at : {a.collected_at}")
    print(f"  country_code : {a.country_code}  /  lang: {a.lang}")
    print(f"  content_len  : {a.content_len}{' ⚠️  0!' if a.content_len == 0 else ' ✅'}")
    print(f"\n  [본문 전체]")
    print(f"  {a.content}")


async def main():
    if not settings.gnews_api_key:
        print("❌ GNEWS_API_KEY가 .env에 없습니다.")
        return

    collected_at = datetime.now(timezone.utc)
    print(f"\n🇸🇦 아랍 수집기 실제 API 샘플 (general 카테고리 {SAMPLE_COUNT}건)")
    print("  GNews API 호출 중...\n")

    async with httpx.AsyncClient(timeout=10) as client:
        params = {
            "lang":   "ar",
            "country": "sa",
            "topic":  "general",
            "max":    SAMPLE_COUNT,
            "apikey": settings.gnews_api_key,
        }
        res = await client.get("https://gnews.io/api/v4/top-headlines", params=params)
        res.raise_for_status()
        data = res.json()

    articles = []
    for item in data.get("articles", []):
        url = item.get("url", "")
        if not url:
            continue
        articles.append(Article(
            title=item.get("title", ""),
            content=item.get("content", ""),
            url=url,
            category="general",
            published_at=item.get("publishedAt", collected_at),
            collected_at=collected_at,
            source_name=item.get("source", {}).get("name", ""),
            country="아랍",
            country_code="sa",
            lang="ar",
        ))

    print(f"{'=' * 65}")
    print(f"  결과 ({len(articles)}건)")
    print(f"{'=' * 65}")
    for i, a in enumerate(articles, 1):
        _print_article(i, a)

    print(f"\n완료 — ⚠️ 항목이 있으면 파싱 로직 확인 필요")


if __name__ == "__main__":
    asyncio.run(main())
