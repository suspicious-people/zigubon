import json
import logging
from datetime import datetime, timezone

import numpy as np


def _parse_embedding(raw) -> np.ndarray:
    if isinstance(raw, str):
        return np.array(json.loads(raw), dtype=np.float32)
    return np.array(raw, dtype=np.float32)

logger = logging.getLogger("ai_service")


def create_pipeline_run(cur) -> int:
    """1. pipeline_runs 레코드 생성 (RUNNING 상태)"""
    # 현재 정시각 기준으로 run_at 생성 (중복 방지를 위해 분/초는 0으로 세팅 권장)
    run_at = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)

    cur.execute(
        """
        INSERT INTO pipeline_runs (run_at, status)
        VALUES (%s, 'RUNNING') ON CONFLICT (run_at) DO
        UPDATE SET status = 'RUNNING'
            RETURNING id
        """,
        (run_at,)
    )
    return cur.fetchone()[0]


def create_issue(cur, pipeline_run_id, country_id, title, article_count):
    """2. 분석된 클러스터를 issues 테이블에 저장"""
    cur.execute(
        """
        INSERT INTO issues (issue_type, title_ko, representative_country_id,
                            article_count, pipeline_run_id, first_detected_at, last_detected_at,
                            status)
        VALUES ('ROOT', %s, %s, %s, %s, NOW(), NOW(), 'ACTIVE') RETURNING id
        """,
        (title, country_id, article_count, pipeline_run_id)
    )
    return cur.fetchone()[0]


def get_active_root_issues(cur, country_id: int, days: int = 7) -> list[dict]:
    """증분 클러스터링용: 최근 days일 내 활성 ROOT 이슈 목록 (centroid embedding 포함).

    반환 형식: [{"id": str, "embedding": np.ndarray, "article_count": int, "title": str, "first_detected_at": str | None, "hot_score": float}, ...]
    """
    cur.execute(
        """
        SELECT i.id, i.embedding, i.article_count, i.title_ko, i.first_detected_at, i.hot_score
        FROM issues i
        WHERE i.issue_type = 'ROOT'
          AND i.representative_country_id = %s
          AND i.last_detected_at >= NOW() - make_interval(days => %s)
          AND i.embedding IS NOT NULL
          AND (i.status IS NULL OR i.status = 'ACTIVE')
        ORDER BY i.last_detected_at DESC
        """,
        (country_id, days),
    )
    rows = cur.fetchall()
    return [
        {
            "id": str(r[0]),
            "embedding": _parse_embedding(r[1]),
            "article_count": r[2] or 1,
            "title": r[3],
            "first_detected_at": r[4].isoformat() if r[4] else None,
            "hot_score": float(r[5]) if r[5] is not None else float(r[2] or 1),
        }
        for r in rows
    ]


def get_sub_issues_for_root(cur, root_issue_id: str) -> list[dict]:
    """증분 SUB 배정용: ROOT 이슈의 SUB 이슈 목록."""
    cur.execute(
        """
        SELECT i.id, i.embedding, i.article_count, i.title_ko
        FROM issues i
        WHERE i.issue_type = 'SUB'
          AND i.parent_id = %s
          AND i.embedding IS NOT NULL
        """,
        (root_issue_id,),
    )
    return [
        {
            "id": str(r[0]),
            "embedding": _parse_embedding(r[1]),
            "article_count": r[2] or 1,
            "title": r[3],
        }
        for r in cur.fetchall()
    ]


def update_sub_issue_after_increment(cur, sub_id: str, new_centroid: np.ndarray, new_article_count: int) -> None:
    """증분 배정: SUB 이슈의 centroid, article_count 갱신."""
    cur.execute(
        """
        UPDATE issues
        SET embedding     = %s::vector,
            article_count = %s
        WHERE id = %s
        """,
        (new_centroid.tolist(), new_article_count, sub_id),
    )


def update_root_issue_after_increment(
    cur,
    issue_id: str,
    new_centroid: np.ndarray,
    new_article_count: int,
    run_id: int,
    hot_score: float,
) -> None:
    """증분 업데이트: ROOT 이슈의 centroid, article_count, hot_score, last_detected_at, pipeline_run_id 갱신."""
    cur.execute(
        """
        UPDATE issues
        SET embedding        = %s::vector,
            article_count    = %s,
            hot_score        = %s,
            last_detected_at = NOW(),
            pipeline_run_id  = %s
        WHERE id = %s
        """,
        (new_centroid.tolist(), new_article_count, hot_score, run_id, issue_id),
    )


def bulk_decay_active_issues(cur, run_id: int, country_id: int) -> None:
    """run 시작 시 모든 활성 이슈에 EMA decay(0.37 × 이전 hot_score) + pipeline_run_id 선반영.
    이번 run에서 새 기사 없어도 Top 10 후보로 유지되고, 이전 run 신규 가산(0.63×N)이 자동 감쇄됨."""
    cur.execute(
        """
        UPDATE issues
        SET hot_score      = 0.37 * COALESCE(hot_score, article_count),
            pipeline_run_id = %s
        WHERE representative_country_id = %s
          AND issue_type = 'ROOT'
          AND last_detected_at >= NOW() - INTERVAL '7 days'
          AND embedding IS NOT NULL
          AND (status IS NULL OR status = 'ACTIVE')
        """,
        (run_id, country_id),
    )


def refresh_top_issues_pipeline_run(cur, run_id: int, country_id: int) -> None:
    """TOP 10 스냅샷에 포함된 이슈들의 pipeline_run_id를 현재 run으로 갱신.
    백엔드 WHERE issues.pipeline_run_id = :run_id 조건에 항상 TOP 10이 잡히도록 보장."""
    cur.execute(
        """
        UPDATE issues
        SET pipeline_run_id = %s
        WHERE id IN (
            SELECT issue_id FROM pipeline_run_top_issues
            WHERE pipeline_run_id = %s AND country_id = %s
        )
        """,
        (run_id, run_id, country_id),
    )


def save_top_issues_snapshot(cur, run_id: int, country_id: int) -> None:
    """매 run 종료 시 국가별 Top 10 이슈 스냅샷 저장."""
    cur.execute(
        """
        INSERT INTO pipeline_run_top_issues (pipeline_run_id, issue_id, country_id, rank, hot_score, article_count)
        SELECT %s, id, %s,
               ROW_NUMBER() OVER (ORDER BY hot_score DESC),
               hot_score,
               article_count
        FROM issues
        WHERE representative_country_id = %s
          AND issue_type = 'ROOT'
          AND last_detected_at >= NOW() - INTERVAL '7 days'
          AND NULLIF(BTRIM(title_ko), '') IS NOT NULL
          AND (status IS NULL OR status = 'ACTIVE')
        ORDER BY hot_score DESC
        LIMIT 10
        ON CONFLICT (pipeline_run_id, issue_id) DO NOTHING
        """,
        (run_id, country_id, country_id),
    )


def get_issue_articles(cur, issue_id: str) -> list[dict]:
    """라벨링용: 이슈에 속한 전체 기사 반환 (임베딩 제외)."""
    cur.execute(
        """
        SELECT a.id, a.original_title, a.original_content, a.url,
               a.category, a.published_at, ns.name AS source_name
        FROM issue_articles ia
        JOIN articles a ON a.id = ia.article_id
        LEFT JOIN news_sources ns ON ns.id = a.source_id
        WHERE ia.issue_id = %s
        ORDER BY a.published_at DESC
        """,
        (issue_id,),
    )
    return [{"id": str(r[0]), "title": r[1] or "", "content": r[2] or "",
             "url": r[3] or "", "category": r[4] or "", "published_at": r[5],
             "source_name": r[6] or ""} for r in cur.fetchall()]


def bulk_inactivate_stale_issues(cur, days: int = 7) -> int:
    """최근 days일 동안 새 기사가 없는 이슈를 일괄 INACTIVE 처리. 변경된 행 수 반환."""
    cur.execute(
        """
        UPDATE issues
        SET status = 'INACTIVE'
        WHERE issue_type = 'ROOT'
          AND last_detected_at < NOW() - make_interval(days => %s)
          AND (status IS NULL OR status = 'ACTIVE')
        """,
        (days,),
    )
    return cur.rowcount


def update_issue_status(cur, issue_id: str, status: str) -> None:
    """이슈 lifecycle 상태 변경. status: 'ACTIVE' | 'INACTIVE' | 'RESOLVED'"""
    cur.execute("UPDATE issues SET status = %s WHERE id = %s", (status, issue_id))


def update_pipeline_status(cur, run_id, total_articles):
    """3. 작업 완료 후 상태 업데이트 (COMPLETED)"""
    cur.execute(
        """
        UPDATE pipeline_runs
        SET status         = 'COMPLETED',
            total_articles = %s
        WHERE id = %s
        """,
        (total_articles, run_id)
    )