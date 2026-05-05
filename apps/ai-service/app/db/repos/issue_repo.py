import logging
from datetime import datetime, timezone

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
                            article_count, pipeline_run_id, first_detected_at, last_detected_at)
        VALUES ('ROOT', %s, %s, %s, %s, NOW(), NOW()) RETURNING id
        """,
        (title, country_id, article_count, pipeline_run_id)
    )
    return cur.fetchone()[0]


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