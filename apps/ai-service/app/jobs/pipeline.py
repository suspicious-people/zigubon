"""
파이프라인 jobs.

논문 방식: 2시간마다 수집 → 즉시 기존 이슈 배정 → others ≥ δsize(10)면 바로 HAC.
- run_pipeline    : 스케줄러 + 수동 실행용 — 수집 → 배정 → δsize HAC
- run_collect_job : 수집만 단독 실행 (수동 테스트용)
- run_cluster_job : 클러스터링만 단독 실행 (수동 테스트용)
"""
import asyncio
import logging
from datetime import datetime, timezone

from app.db.repos.pipeline_run_repo import (
    complete_pipeline_run,
    count_clustered_articles_for_run,
    create_pipeline_run,
    fail_pipeline_run,
)
from app.jobs.collect_articles import run as collect_run
from app.clustering.clustering_service import run_clustering_pipeline
from app.jobs.generate_issue_summaries import generate_pipeline_summaries
from app.jobs.pipeline_control import get_pipeline_auto_enabled

logger = logging.getLogger("ai_service")

_pipeline_running = False
_pipeline_started_at: datetime | None = None


def _fmt(seconds: float) -> str:
    h, remainder = divmod(int(seconds), 3600)
    m, s = divmod(remainder, 60)
    if h > 0:
        return f"{h}시간 {m}분 {s}초"
    return f"{m}분 {s}초"


def get_pipeline_execution_state() -> dict:
    return {
        "pipeline_running": _pipeline_running,
        "pipeline_started_at": _pipeline_started_at,
    }


async def run_collect_job() -> None:
    """수집 job — 2시간마다 실행. 기사 수집 + 임베딩 저장만 수행."""
    logger.info("[collect-job] 수집 시작")
    start = asyncio.get_event_loop().time()
    try:
        await collect_run()
        logger.info("[collect-job] 완료 (%s)", _fmt(asyncio.get_event_loop().time() - start))
    except Exception as e:
        logger.error("[collect-job] 실패 (%s): %s", _fmt(asyncio.get_event_loop().time() - start), e)


async def run_cluster_job() -> None:
    """클러스터링 job — 6시간마다 실행. 증분 클러스터링만 수행."""
    logger.info("[cluster-job] 클러스터링 시작")
    start = asyncio.get_event_loop().time()

    run_id = await asyncio.to_thread(create_pipeline_run)
    logger.info("[cluster-job] pipeline_run_id=%d 생성", run_id)

    try:
        await run_clustering_pipeline(run_id=run_id)

        summary_start = asyncio.get_event_loop().time()
        summary_report = await asyncio.to_thread(generate_pipeline_summaries, run_id)
        logger.info(
            "[cluster-job] 요약 생성 완료 (%s) — total=%d generated=%d skipped=%d failed=%d",
            _fmt(asyncio.get_event_loop().time() - summary_start),
            summary_report.total,
            summary_report.generated,
            summary_report.skipped,
            summary_report.failed,
        )

        total = await asyncio.to_thread(count_clustered_articles_for_run, run_id)
        await asyncio.to_thread(complete_pipeline_run, run_id, total)
        logger.info("[cluster-job] 완료 — pipeline_run_id=%d (%s)", run_id, _fmt(asyncio.get_event_loop().time() - start))
    except Exception as e:
        await asyncio.to_thread(fail_pipeline_run, run_id)
        logger.error("[cluster-job] 실패 — pipeline_run_id=%d (%s): %s", run_id, _fmt(asyncio.get_event_loop().time() - start), e)


async def run_pipeline() -> None:
    """메인 job — 2시간마다 스케줄 실행. 수집 → 기존 이슈 배정 → others ≥ δsize(10)면 즉시 HAC."""
    global _pipeline_running, _pipeline_started_at

    auto_enabled, _, _ = get_pipeline_auto_enabled()
    if not auto_enabled:
        logger.info("[pipeline] 자동 실행 비활성화 상태 — 이번 스케줄은 건너뜁니다.")
        return

    if _pipeline_running:
        logger.info("[pipeline] 이미 실행 중 — 이번 스케줄은 건너뜁니다.")
        return

    _pipeline_running = True
    _pipeline_started_at = datetime.now(timezone.utc)
    logger.info("[pipeline] 전체 파이프라인 시작")
    pipeline_start = asyncio.get_event_loop().time()

    run_id = await asyncio.to_thread(create_pipeline_run)
    logger.info("[pipeline] pipeline_run_id=%d 생성", run_id)

    try:
        collect_start = asyncio.get_event_loop().time()
        await collect_run(run_id=run_id)
        logger.info("[pipeline] 수집 완료 (%s)", _fmt(asyncio.get_event_loop().time() - collect_start))

        cluster_start = asyncio.get_event_loop().time()
        await run_clustering_pipeline(run_id=run_id)
        logger.info("[pipeline] 클러스터링 완료 (%s)", _fmt(asyncio.get_event_loop().time() - cluster_start))

        summary_start = asyncio.get_event_loop().time()
        summary_report = await asyncio.to_thread(generate_pipeline_summaries, run_id)
        logger.info(
            "[pipeline] 요약 생성 완료 (%s) — total=%d generated=%d skipped=%d failed=%d",
            _fmt(asyncio.get_event_loop().time() - summary_start),
            summary_report.total,
            summary_report.generated,
            summary_report.skipped,
            summary_report.failed,
        )

        total = await asyncio.to_thread(count_clustered_articles_for_run, run_id)
        await asyncio.to_thread(complete_pipeline_run, run_id, total)
        logger.info("[pipeline] 전체 완료 — pipeline_run_id=%d (총 %s)", run_id, _fmt(asyncio.get_event_loop().time() - pipeline_start))

    except Exception as e:
        await asyncio.to_thread(fail_pipeline_run, run_id)
        logger.error("[pipeline] 실패 — pipeline_run_id=%d (%s): %s", run_id, _fmt(asyncio.get_event_loop().time() - pipeline_start), e)
    finally:
        _pipeline_running = False
        _pipeline_started_at = None


if __name__ == "__main__":
    import sys
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stdout,
    )
    asyncio.run(run_pipeline())
