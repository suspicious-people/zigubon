"""pipeline_runs 테이블 — 배치 실행 기록 관리."""
from datetime import datetime, timezone
from app.db.postgres import get_connection


def create_pipeline_run() -> int:
    """배치 시작 시 RUNNING 레코드 생성. pipeline_run_id 반환."""
    run_at = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO pipeline_runs (run_at, status)
                VALUES (%s, 'RUNNING')
                ON CONFLICT (run_at) DO UPDATE SET status = 'RUNNING'
                RETURNING id
                """,
                (run_at,),
            )
            return cur.fetchone()[0]


def complete_pipeline_run(run_id: int, total_articles: int) -> None:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE pipeline_runs SET status = 'COMPLETED', total_articles = %s WHERE id = %s",
                (total_articles, run_id),
            )


def fail_pipeline_run(run_id: int) -> None:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE pipeline_runs SET status = 'FAILED' WHERE id = %s",
                (run_id,),
            )


def count_clustered_articles_for_run(run_id: int) -> int:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT COUNT(DISTINCT issue_articles.article_id)
                FROM issue_articles
                JOIN issues ON issues.id = issue_articles.issue_id
                WHERE issues.pipeline_run_id = %s
                """,
                (run_id,),
            )
            return int(cur.fetchone()[0])


def get_latest_pipeline_run() -> dict | None:
    """가장 최근 파이프라인 실행 기록을 조회한다."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, run_at, status, total_articles, created_at
                FROM pipeline_runs
                ORDER BY run_at DESC, id DESC
                LIMIT 1
                """
            )
            row = cur.fetchone()
            if row is None:
                return None

            return {
                "id": row[0],
                "run_at": row[1],
                "status": row[2],
                "total_articles": row[3],
                "created_at": row[4],
            }
