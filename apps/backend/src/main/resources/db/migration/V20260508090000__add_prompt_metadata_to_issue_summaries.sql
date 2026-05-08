ALTER TABLE issue_summaries
    ADD COLUMN IF NOT EXISTS prompt_version VARCHAR(50) NOT NULL DEFAULT 'legacy',
    ADD COLUMN IF NOT EXISTS model VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_issue_summaries_prompt_status
    ON issue_summaries (prompt_version, status);
