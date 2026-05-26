"""
수집 job — 수집 → 전처리 → DB 저장 → 국가별 분리 반환.
cluster job에 데이터를 넘기는 역할만 한다. 클러스터링 코드 없음.
"""
import asyncio
import logging
import time

from app.collection.collector import collect_articles
from app.collection.models import Article
from app.collection.preprocess import preprocess_articles, group_by_country
from app.clustering.embedder import embed_documents
from app.db.repos.news_source_repo import upsert_sources
from app.db.repos.pipeline_run_repo import create_pipeline_run, complete_pipeline_run, fail_pipeline_run
from app.db.repos.article_repo import (
    bulk_insert_articles,
    find_urls_missing_embeddings,
    save_article_embeddings_by_url,
)

logger = logging.getLogger("ai_service")


async def run(run_id: int | None = None) -> dict[str, list[Article]]:
    """run_id가 주어지면 외부(pipeline.py)에서 관리하는 레코드를 사용하고,
    없으면 독립 실행 모드로 자체 pipeline_run 레코드를 생성한다."""
    logger.info("[job:collect] 시작")

    standalone = run_id is None
    if standalone:
        run_id = await asyncio.to_thread(create_pipeline_run)
        logger.info("[job:collect] pipeline_run_id=%d 생성 (독립 실행)", run_id)
    else:
        logger.info("[job:collect] pipeline_run_id=%d 사용 (파이프라인 통합)", run_id)

    try:
        raw = await collect_articles()
        processed = preprocess_articles(raw)
        by_country = group_by_country(processed)

        all_articles = [a for articles in by_country.values() for a in articles]
        logger.info("[job:collect] 전체 수집 %d건 — DB 저장 시작", len(all_articles))

        source_id_map = await asyncio.to_thread(upsert_sources)
        saved = await asyncio.to_thread(bulk_insert_articles, all_articles, source_id_map)
        logger.info("[job:collect] DB 저장 완료: %d건 신규 / %d건 중복 skip", saved, len(all_articles) - saved)

        # 국가별로 embedding IS NULL인 기사만 임베딩 계산 후 저장
        t0 = time.perf_counter()
        total_embedded = 0
        for country_code, arts in by_country.items():
            if not arts:
                continue
            missing_urls = await asyncio.to_thread(find_urls_missing_embeddings, [a.url for a in arts])
            missing_arts = [a for a in arts if a.url in missing_urls]
            if not missing_arts:
                logger.info("[job:collect] %s 임베딩 대상 없음 (%d건 기존 캐시)", country_code, len(arts))
                continue

            logger.info(
                "[job:collect] %s 임베딩 대상 %d건 / 수집 %d건",
                country_code,
                len(missing_arts),
                len(arts),
            )
            texts = [a.clean_text for a in missing_arts]
            embs = await asyncio.to_thread(embed_documents, texts, 8, False)
            updated = await asyncio.to_thread(save_article_embeddings_by_url, missing_arts, embs)
            total_embedded += updated
        logger.info("[job:collect] 임베딩 계산 완료: %d건 신규 저장 (소요: %.1fs)", total_embedded, time.perf_counter() - t0)

        if standalone:
            await asyncio.to_thread(complete_pipeline_run, run_id, len(all_articles))

        for code, articles in by_country.items():
            logger.info("[job:collect] %s: %d건", code, len(articles))
        return by_country

    except Exception:
        if standalone:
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
