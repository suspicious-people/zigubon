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
        print(f"\n[{country_name} ({country_code})] Top {len(results)} 이슈")
        for r in results:
            print(f"  {r.rank}위 ({r.article_count}건): {r.keywords}")

    return cluster_output


if __name__ == "__main__":
    # 수동 실행으로 클러스터링 결과 확인
    # 실행: python -m app.jobs.build_issue_clusters
    import asyncio
    import sys
    import logging
    from app.jobs.collect_articles import run as collect_run

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )

    async def _main():
        articles = await collect_run()
        await run(articles)

    asyncio.run(_main())
