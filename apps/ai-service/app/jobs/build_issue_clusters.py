"""
클러스터링 job — 인자로 받은 articles_by_country를 클러스터링하고 결과 출력.
collect job을 내부에서 호출하지 않는다.
이유: cluster job이 collect를 내부 호출하면 스케줄러에서 수집이 두 번 실행됨.
"""
import logging

from app.collection.models import Article
from app.clustering.cluster_builder import build_issue_clusters
from app.clustering.hierarchy_builder import build_cluster_hierarchy

logger = logging.getLogger("ai_service")


async def run(articles_by_country: dict[str, list[Article]]) -> dict[str, dict]:
    logger.info("[job:cluster] 시작")

    cluster_output = build_issue_clusters(articles_by_country)
    build_cluster_hierarchy(cluster_output)  # MVP: 빈 dict, 결과 미사용

    print("\n" + "=" * 60)
    print("클러스터링 결과 요약")
    print("=" * 60)
    for country_code, output in cluster_output.items():
        results = output.get("results", [])
        country_name = articles_by_country[country_code][0].country
        total = len(articles_by_country[country_code])
        clustered = sum(r.article_count for r in results)
        noise = total - clustered
        print(f"\n[{country_name} ({country_code})] 총 {total}건 수집 | 클러스터 배정 {clustered}건 / 노이즈 {noise}건 | Top {len(results)} 이슈")
        for r in results:
            print(f"  {r.rank}위 ({r.article_count}건): {r.keywords}")

    return cluster_output


if __name__ == "__main__":
    # 수동 실행으로 클러스터링 결과 확인
    # 실행:
    #   python -m app.jobs.build_issue_clusters            ← 수집 + 클러스터링 (캐시 저장)
    #   python -m app.jobs.build_issue_clusters --use-cache ← 캐시 재사용 (수집 생략)
    import asyncio
    import sys
    import logging
    import pickle
    import pathlib
    from app.jobs.collect_articles import run as collect_run

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )

    _CACHE_PATH = pathlib.Path(".cache/articles_cache.pkl")
    USE_CACHE = "--use-cache" in sys.argv

    async def _main():
        if USE_CACHE and _CACHE_PATH.exists():
            logger.info("[main] 캐시에서 수집 데이터 로드: %s", _CACHE_PATH)
            with open(_CACHE_PATH, "rb") as f:
                articles = pickle.load(f)
            for code, arts in articles.items():
                logger.info("[main] %s: %d건 (캐시)", code, len(arts))
        else:
            articles = await collect_run()
            _CACHE_PATH.parent.mkdir(exist_ok=True)
            with open(_CACHE_PATH, "wb") as f:
                pickle.dump(articles, f)
            logger.info("[main] 수집 데이터 캐시 저장 완료: %s", _CACHE_PATH)

        await run(articles)

    asyncio.run(_main())
