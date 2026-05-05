"""pipeline_runs 테이블 — 배치 실행 기록 관리."""
from datetime import datetime, timezone
from app.db.postgres import get_connection


def create_pipeline_run() -> int:
    """배치 시작 시 RUNNING 레코드 생성. pipeline_run_id 반환."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO pipeline_runs (run_at, status)
                VALUES (%s, 'RUNNING')
                ON CONFLICT (run_at) DO UPDATE SET status = 'RUNNING'
                RETURNING id
                """,
                (datetime.now(timezone.utc),),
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
