CREATE TABLE IF NOT EXISTS persona_issue_recommendation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    persona_snapshot_hash CHAR(64) NOT NULL,
    latest_pipeline_run_id BIGINT NOT NULL REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    algorithm_version VARCHAR(50) NOT NULL,
    issue_summary_prompt_version VARCHAR(50) NOT NULL,
    limit_count INTEGER NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_persona_issue_recommendation_runs_context
        UNIQUE (
            persona_id,
            persona_snapshot_hash,
            latest_pipeline_run_id,
            algorithm_version,
            issue_summary_prompt_version,
            limit_count
        )
);

CREATE INDEX IF NOT EXISTS ix_persona_issue_recommendation_runs_user_persona
    ON persona_issue_recommendation_runs (user_id, persona_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS persona_issue_recommendation_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recommendation_run_id UUID NOT NULL
        REFERENCES persona_issue_recommendation_runs(id) ON DELETE CASCADE,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    issue_pipeline_run_id BIGINT NOT NULL REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    issue_pipeline_run_at TIMESTAMPTZ NOT NULL,
    rank_order INTEGER NOT NULL,
    issue_title TEXT NOT NULL,
    issue_summary TEXT,
    country_code VARCHAR(10),
    country_name VARCHAR(100),
    category VARCHAR(100),
    perspective_type VARCHAR(20),
    personal_labels TEXT,
    company_labels TEXT,
    personal_match_label VARCHAR(100),
    personal_match_group VARCHAR(50),
    company_match_label VARCHAR(100),
    company_match_group VARCHAR(50),
    hot_score NUMERIC,
    similarity NUMERIC,
    recommendation_score NUMERIC,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_persona_issue_recommendation_items_rank
        UNIQUE (recommendation_run_id, rank_order),
    CONSTRAINT ux_persona_issue_recommendation_items_issue
        UNIQUE (recommendation_run_id, issue_id)
);

CREATE INDEX IF NOT EXISTS ix_persona_issue_recommendation_items_issue_id
    ON persona_issue_recommendation_items (issue_id);
