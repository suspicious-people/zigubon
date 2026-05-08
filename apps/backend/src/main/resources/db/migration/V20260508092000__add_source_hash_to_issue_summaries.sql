ALTER TABLE issue_summaries
    ADD COLUMN IF NOT EXISTS source_article_ids_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_issue_summaries_prompt_source_hash
    ON issue_summaries (prompt_version, source_article_ids_hash);
