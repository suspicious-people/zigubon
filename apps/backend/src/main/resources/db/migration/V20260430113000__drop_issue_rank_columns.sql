/* =========================================================
   Use hot scores instead of persisted rank columns
   ========================================================= */

ALTER TABLE issues
    DROP COLUMN IF EXISTS country_rank;

ALTER TABLE sub_issues
    DROP COLUMN IF EXISTS sub_rank,
    ADD COLUMN IF NOT EXISTS hot_score NUMERIC(10, 4) NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS idx_issues_representative_country_id;
DROP INDEX IF EXISTS idx_issues_pipeline_run_id;
DROP INDEX IF EXISTS idx_sub_issues_issue_id;

CREATE INDEX IF NOT EXISTS idx_issues_representative_country_id
    ON issues (representative_country_id, hot_score DESC);

CREATE INDEX IF NOT EXISTS idx_issues_pipeline_run_id
    ON issues (pipeline_run_id, representative_country_id, hot_score DESC);

CREATE INDEX IF NOT EXISTS idx_sub_issues_issue_id
    ON sub_issues (issue_id, hot_score DESC);
