"""
수집 job — 수집 → 전처리 → 국가별 분리 반환.
cluster job에 데이터를 넘기는 역할만 한다. 클러스터링 코드 없음.
"""
import asyncio
import logging

from app.collection.collector import collect_articles
from app.collection.models import Article
from app.collection.preprocess import preprocess_articles, group_by_country

logger = logging.getLogger("ai_service")


async def run() -> dict[str, list[Article]]:
    logger.info("[job:collect] 시작")
    raw = await collect_articles()
    processed = preprocess_articles(raw)
    by_country = group_by_country(processed)
    for code, articles in by_country.items():
        logger.info("[job:collect] %s: %d건", code, len(articles))
    return by_country


if __name__ == "__main__":
    # 수동 실행으로 수집 결과 확인
    # 실행: python -m app.jobs.collect_articles
    import sys
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )

    result = asyncio.run(run())
    print("\n" + "=" * 50)
    print("수집 결과")
    print("=" * 50)
    for code, articles in result.items():
        print(f"\n[{code}] {len(articles)}건")
        if articles:
            sample = articles[0]
            print(f"  샘플 제목: {sample.title[:60]}")
            print(f"  본문 길이: {sample.content_len}자")
            print(f"  언론사:   {sample.source_name}")
