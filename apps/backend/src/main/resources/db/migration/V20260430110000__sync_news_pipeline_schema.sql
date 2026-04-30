/* =========================================================
   Sync news pipeline schema
   ========================================================= */

CREATE TABLE IF NOT EXISTS pipeline_runs (
    id BIGSERIAL PRIMARY KEY,
    run_at TIMESTAMPTZ NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'RUNNING'
        CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED')),
    total_articles INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE issues
    ADD COLUMN IF NOT EXISTS pipeline_run_id BIGINT,
    ADD COLUMN IF NOT EXISTS country_rank INT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_class rt ON rt.oid = c.confrelid
        WHERE c.contype = 'f'
          AND t.relname = 'issues'
          AND rt.relname = 'pipeline_runs'
          AND EXISTS (
              SELECT 1
              FROM unnest(c.conkey) AS conkey_col(attnum)
              JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = conkey_col.attnum
              WHERE a.attname = 'pipeline_run_id'
          )
    ) THEN
        ALTER TABLE issues
            ADD CONSTRAINT fk_issues_pipeline_run_id
            FOREIGN KEY (pipeline_run_id) REFERENCES pipeline_runs(id) ON DELETE SET NULL;
    END IF;
END $$;

ALTER TABLE sub_issues
    ADD COLUMN IF NOT EXISTS background_ko TEXT,
    ADD COLUMN IF NOT EXISTS pipeline_run_id BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_class rt ON rt.oid = c.confrelid
        WHERE c.contype = 'f'
          AND t.relname = 'sub_issues'
          AND rt.relname = 'pipeline_runs'
          AND EXISTS (
              SELECT 1
              FROM unnest(c.conkey) AS conkey_col(attnum)
              JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = conkey_col.attnum
              WHERE a.attname = 'pipeline_run_id'
          )
    ) THEN
        ALTER TABLE sub_issues
            ADD CONSTRAINT fk_sub_issues_pipeline_run_id
            FOREIGN KEY (pipeline_run_id) REFERENCES pipeline_runs(id) ON DELETE SET NULL;
    END IF;
END $$;

ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS issue_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_class rt ON rt.oid = c.confrelid
        WHERE c.contype = 'f'
          AND t.relname = 'articles'
          AND rt.relname = 'issues'
          AND EXISTS (
              SELECT 1
              FROM unnest(c.conkey) AS conkey_col(attnum)
              JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = conkey_col.attnum
              WHERE a.attname = 'issue_id'
          )
    ) THEN
        ALTER TABLE articles
            ADD CONSTRAINT fk_articles_issue_id
            FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE SET NULL;
    END IF;
END $$;

ALTER TABLE articles
    DROP COLUMN IF EXISTS summary_ko;

DROP INDEX IF EXISTS idx_issues_embedding_hnsw;
DROP INDEX IF EXISTS idx_sub_issues_embedding_hnsw;

-- Existing 1536-dimensional issue embeddings cannot be cast to 384 dimensions.
UPDATE issues
SET embedding = NULL
WHERE embedding IS NOT NULL;

UPDATE sub_issues
SET embedding = NULL
WHERE embedding IS NOT NULL;

ALTER TABLE issues
    ALTER COLUMN embedding TYPE VECTOR(384);

ALTER TABLE sub_issues
    ALTER COLUMN embedding TYPE VECTOR(384);

DROP INDEX IF EXISTS idx_issues_representative_country_id;

CREATE INDEX IF NOT EXISTS idx_issues_representative_country_id
    ON issues (representative_country_id, country_rank);

CREATE INDEX IF NOT EXISTS idx_issues_pipeline_run_id
    ON issues (pipeline_run_id, representative_country_id, country_rank);

CREATE INDEX IF NOT EXISTS idx_sub_issues_pipeline_run_id
    ON sub_issues (pipeline_run_id);

CREATE INDEX IF NOT EXISTS idx_articles_issue_id
    ON articles (issue_id);

CREATE INDEX IF NOT EXISTS idx_pipeline_runs_run_at
    ON pipeline_runs (run_at DESC);

CREATE INDEX IF NOT EXISTS idx_sub_issues_embedding_hnsw
    ON sub_issues USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_issues_embedding_hnsw
    ON issues USING hnsw (embedding vector_cosine_ops);
