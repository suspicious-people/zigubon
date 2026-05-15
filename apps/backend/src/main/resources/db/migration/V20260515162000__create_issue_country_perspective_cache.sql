CREATE TABLE IF NOT EXISTS issue_country_perspective_cache (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    target_country_code VARCHAR(10) NOT NULL,
    target_country_name VARCHAR(100) NOT NULL,
    answer_text TEXT NOT NULL,
    speech_text TEXT,
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    source VARCHAR(100) NOT NULL,
    query TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (issue_id, target_country_code)
);

CREATE INDEX IF NOT EXISTS ix_issue_country_perspective_cache_updated_at
    ON issue_country_perspective_cache (updated_at DESC);
