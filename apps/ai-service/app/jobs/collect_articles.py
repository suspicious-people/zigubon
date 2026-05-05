"""
수집 job — 수집 → 전처리 → DB 저장 → 국가별 분리 반환.
cluster job에 데이터를 넘기는 역할만 한다. 클러스터링 코드 없음.
"""
import asyncio
import logging

from app.collection.collector import collect_articles
from app.collection.models import Article
from app.collection.preprocess import preprocess_articles, group_by_country
from app.db.repos.news_source_repo import upsert_sources
from app.db.repos.pipeline_run_repo import create_pipeline_run, complete_pipeline_run, fail_pipeline_run
from app.db.repos.article_repo import bulk_insert_articles

logger = logging.getLogger("ai_service")


async def run() -> dict[str, list[Article]]:
    logger.info("[job:collect] 시작")

    run_id = await asyncio.to_thread(create_pipeline_run)
    logger.info("[job:collect] pipeline_run_id=%d 생성", run_id)

    try:
        raw = await collect_articles()
        processed = preprocess_articles(raw)
        by_country = group_by_country(processed)

        all_articles = [a for articles in by_country.values() for a in articles]
        logger.info("[job:collect] 전체 수집 %d건 — DB 저장 시작", len(all_articles))

        source_id_map = await asyncio.to_thread(upsert_sources)
        saved = await asyncio.to_thread(bulk_insert_articles, all_articles, source_id_map)
        logger.info("[job:collect] DB 저장 완료: %d건 신규 / %d건 중복 skip", saved, len(all_articles) - saved)

        await asyncio.to_thread(complete_pipeline_run, run_id, len(all_articles))

        for code, articles in by_country.items():
            logger.info("[job:collect] %s: %d건", code, len(articles))
        return by_country

    except Exception:
        await asyncio.to_thread(fail_pipeline_run, run_id)
        raise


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
