-- issue_articles에 pipeline_run_id 추가 (기사가 어느 run에서 배정됐는지 추적)
ALTER TABLE issue_articles
    ADD COLUMN pipeline_run_id BIGINT REFERENCES pipeline_runs (id);

-- 각 run의 Top 10 이슈 스냅샷 테이블
CREATE TABLE pipeline_run_top_issues
(
    id              BIGSERIAL PRIMARY KEY,
    pipeline_run_id BIGINT  NOT NULL REFERENCES pipeline_runs (id),
    issue_id        UUID    NOT NULL REFERENCES issues (id),
    country_id      BIGINT  NOT NULL REFERENCES countries (id),
    rank            INT     NOT NULL,
    hot_score       NUMERIC,
    article_count   INT,
    UNIQUE (pipeline_run_id, issue_id)
);

CREATE INDEX idx_prti_pipeline_run_id ON pipeline_run_top_issues (pipeline_run_id);
CREATE INDEX idx_prti_issue_id ON pipeline_run_top_issues (issue_id);
