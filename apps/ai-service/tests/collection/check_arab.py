"""
아랍 수집기 실제 API 샘플 출력 스크립트

실행: VS Code ▶ 버튼 또는
      /c/Users/SSAFY/miniforge3/python.exe tests/collection/check_arab.py

GNews API로 전 카테고리(4개)에서 각 5건씩 호출해서 전체 컬럼을 출력한다.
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
from app.collection.sources.arab import _TOPICS, _GNEWS_URL

SAMPLE_COUNT = 5  # 카테고리별 호출할 기사 수


def _print_article(i: int, a: Article):
    article_dict = a.model_dump()

    print(f"🔥 [검증 {i}] {article_dict['category']} 섹션 데이터 모델 전체 값")

    print(f"▶ 제목(title): {article_dict['title']}")
    print(f"▶ URL(url): {article_dict['url']}")
    print(f"▶ 언론사(source_name): {article_dict['source_name']}")
    print(f"▶ 카테고리(category): {article_dict['category']}")
    print(f"▶ 발행일(published_at): {article_dict['published_at']}")
    print(f"▶ 수집일(collected_at): {article_dict['collected_at']}")

    print(f"▶ 국가(country): {article_dict['country']}")
    print(f"▶ 국가코드(country_code): {article_dict['country_code']}")
    print(f"▶ 언어(lang): {article_dict['lang']}")

    print("-" * 20 + " [ 본문 전문 (Full Text) ] " + "-" * 20)
    print(article_dict['content'])
    print("-" * 60)

    print(f"▶ 본문 글자수(content_len): {article_dict['content_len']}자")
    print(f"▶ 전처리 텍스트(clean_text): '{article_dict['clean_text']}' (현재 빈값, 전처리 단계에서 채워짐)")
    print("=" * 90)


async def main():
    if not settings.gnews_api_key:
        print("❌ GNEWS_API_KEY가 .env에 없습니다.")
        return

    collected_at = datetime.now(timezone.utc)
    print(f"\n🇸🇦 아랍 수집기 전 카테고리 샘플 ({len(_TOPICS)}개 카테고리 × {SAMPLE_COUNT}건)")
    print("  GNews API 호출 중...\n")

    async with httpx.AsyncClient(timeout=10) as client:
        for topic in _TOPICS:
            print(f"\n{'=' * 90}")
            print(f"  📂 카테고리: {topic}")
            print(f"{'=' * 90}")

            params = {
                "lang":    "ar",
                "country": "sa",
                "topic":   topic,
                "max":     SAMPLE_COUNT,
                "apikey":  settings.gnews_api_key,
            }
            try:
                res = await client.get(_GNEWS_URL, params=params)
                res.raise_for_status()
                data = res.json()
            except Exception as e:
                print(f"❌ API 호출 실패: {e}")
                continue

            articles = []
            for item in data.get("articles", []):
                url = item.get("url", "")
                if not url:
                    continue
                articles.append(Article(
                    title=item.get("title", ""),
                    content=item.get("content", ""),
                    url=url,
                    category=topic,
                    published_at=item.get("publishedAt", collected_at),
                    collected_at=collected_at,
                    source_name=item.get("source", {}).get("name", ""),
                    country="아랍",
                    country_code="sa",
                    lang="ar",
                ))

            print(f"  {len(articles)}건 확보\n")

            if articles:
                for i, a in enumerate(articles, 1):
                    _print_article(i, a)
            else:
                print("❌ 수집된 데이터가 없습니다.")


if __name__ == "__main__":
    asyncio.run(main())
