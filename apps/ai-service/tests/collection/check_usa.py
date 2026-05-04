"""
미국 수집기 실제 API 샘플 출력 스크립트

실행: VS Code ▶ 버튼 또는
      /c/Users/SSAFY/miniforge3/python.exe tests/collection/check_usa.py

NYT Article Search API를 실제로 호출해서 Politics 데스크 최신 3건의 전체 컬럼을 출력한다.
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
    print(f"  source_name  : {a.source_name}")
    print(f"  published_at : {a.published_at}{' ⚠️  collected_at과 동일!' if pub_eq_col else ' ✅'}")
    print(f"  collected_at : {a.collected_at}")
    print(f"  country_code : {a.country_code}  /  lang: {a.lang}")
    print(f"  content_len  : {a.content_len}{' ⚠️  0!' if a.content_len == 0 else ' ✅'}")
    print(f"\n  [본문 전체]")
    print(f"  {a.content}")


async def main():
    if not settings.nyt_api_key:
        print("❌ NYT_API_KEY가 .env에 없습니다.")
        return

    collected_at = datetime.now(timezone.utc)
    print(f"\n🇺🇸 미국 수집기 실제 API 샘플 (Politics 데스크 {SAMPLE_COUNT}건)")
    print("  NYT API 호출 중...\n")

    async with httpx.AsyncClient(timeout=20) as client:
        params = {
            "fq":      'desk:("Politics") AND typeOfMaterials:("News")',
            "sort":    "newest",
            "page":    0,
            "api-key": settings.nyt_api_key,
        }
        res = await client.get(
            "https://api.nytimes.com/svc/search/v2/articlesearch.json",
            params=params,
        )
        res.raise_for_status()
        docs = res.json().get("response", {}).get("docs", [])

    articles = []
    for d in docs[:SAMPLE_COUNT]:
        content = d.get("abstract", "") or d.get("lead_paragraph", "")
        if not content:
            continue
        articles.append(Article(
            title=d.get("headline", {}).get("main", "No Title"),
            content=content,
            url=d.get("web_url", ""),
            category="Politics",
            published_at=d.get("pub_date", collected_at),
            collected_at=collected_at,
            source_name="New York Times",
            country="미국",
            country_code="us",
            lang="en",
        ))

    print(f"{'=' * 65}")
    print(f"  결과 ({len(articles)}건)")
    print(f"{'=' * 65}")
    for i, a in enumerate(articles, 1):
        _print_article(i, a)

    print(f"\n완료 — ⚠️ 항목이 있으면 파싱 로직 확인 필요")


if __name__ == "__main__":
    asyncio.run(main())
