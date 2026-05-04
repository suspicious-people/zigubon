/* =========================================================
   Merge sub_issues into hierarchical issues and split summaries
   ========================================================= */

ALTER TABLE issues
    ADD COLUMN IF NOT EXISTS parent_id UUID,
    ADD COLUMN IF NOT EXISTS issue_type VARCHAR(20) NOT NULL DEFAULT 'ROOT';

CREATE TABLE IF NOT EXISTS issue_summaries (
    issue_id UUID PRIMARY KEY REFERENCES issues(id) ON DELETE CASCADE,
    summary_ko TEXT,
    background_ko TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'READY', 'FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO issue_summaries (
    issue_id,
    summary_ko,
    background_ko,
    status,
    created_at,
    updated_at
)
SELECT
    id,
    summary_ko,
    background_ko,
    'READY',
    created_at,
    updated_at
FROM issues
WHERE summary_ko IS NOT NULL
   OR background_ko IS NOT NULL
ON CONFLICT (issue_id) DO UPDATE
SET
    summary_ko = EXCLUDED.summary_ko,
    background_ko = EXCLUDED.background_ko,
    status = EXCLUDED.status,
    updated_at = EXCLUDED.updated_at;

INSERT INTO issues (
    id,
    parent_id,
    issue_type,
    title_ko,
    first_detected_at,
    last_detected_at,
    representative_country_id,
    hot_score,
    article_count,
    embedding,
    pipeline_run_id,
    created_at,
    updated_at
)
SELECT
    sub_issues.id,
    sub_issues.issue_id,
    'SUB',
    sub_issues.title_ko,
    sub_issues.first_detected_at,
    sub_issues.last_detected_at,
    parent_issues.representative_country_id,
    sub_issues.hot_score,
    sub_issues.article_count,
    sub_issues.embedding,
    COALESCE(sub_issues.pipeline_run_id, parent_issues.pipeline_run_id),
    sub_issues.created_at,
    sub_issues.updated_at
FROM sub_issues
JOIN issues parent_issues ON parent_issues.id = sub_issues.issue_id
ON CONFLICT (id) DO NOTHING;

INSERT INTO issue_summaries (
    issue_id,
    summary_ko,
    background_ko,
    status,
    created_at,
    updated_at
)
SELECT
    id,
    summary_ko,
    background_ko,
    'READY',
    created_at,
    updated_at
FROM sub_issues
WHERE summary_ko IS NOT NULL
   OR background_ko IS NOT NULL
ON CONFLICT (issue_id) DO UPDATE
SET
    summary_ko = EXCLUDED.summary_ko,
    background_ko = EXCLUDED.background_ko,
    status = EXCLUDED.status,
    updated_at = EXCLUDED.updated_at;

INSERT INTO issue_summary_articles (issue_id, article_id, source_rank, created_at)
SELECT sub_issue_id, article_id, source_rank, created_at
FROM sub_issue_summary_articles
ON CONFLICT DO NOTHING;

UPDATE articles
SET issue_id = sub_issue_id
WHERE sub_issue_id IS NOT NULL;

DROP INDEX IF EXISTS idx_sub_issue_summary_articles_article_id;
DROP INDEX IF EXISTS idx_articles_sub_issue_id;
DROP INDEX IF EXISTS idx_sub_issues_pipeline_run_id;
DROP INDEX IF EXISTS idx_sub_issues_issue_id;
DROP INDEX IF EXISTS idx_sub_issues_embedding_hnsw;

DROP TABLE IF EXISTS sub_issue_summary_articles;

ALTER TABLE articles
    DROP COLUMN IF EXISTS sub_issue_id;

DROP TABLE IF EXISTS sub_issues;

ALTER TABLE issues
    DROP COLUMN IF EXISTS summary_ko,
    DROP COLUMN IF EXISTS background_ko,
    DROP COLUMN IF EXISTS status;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_issues_parent_id'
    ) THEN
        ALTER TABLE issues
            ADD CONSTRAINT fk_issues_parent_id
            FOREIGN KEY (parent_id) REFERENCES issues(id) ON DELETE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_issues_issue_type'
    ) THEN
        ALTER TABLE issues
            ADD CONSTRAINT chk_issues_issue_type
            CHECK (issue_type IN ('ROOT', 'SUB'));
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_issues_parent_matches_type'
    ) THEN
        ALTER TABLE issues
            ADD CONSTRAINT chk_issues_parent_matches_type
            CHECK (
                (issue_type = 'ROOT' AND parent_id IS NULL)
                OR
                (issue_type = 'SUB' AND parent_id IS NOT NULL)
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_issues_parent_id
    ON issues (parent_id, hot_score DESC);

CREATE INDEX IF NOT EXISTS idx_issues_issue_type
    ON issues (issue_type);

CREATE INDEX IF NOT EXISTS idx_issue_summaries_status
    ON issue_summaries (status);
