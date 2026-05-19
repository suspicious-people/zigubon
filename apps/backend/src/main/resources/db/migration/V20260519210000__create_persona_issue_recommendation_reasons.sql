CREATE TABLE IF NOT EXISTS persona_issue_recommendation_reasons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    persona_snapshot_hash CHAR(64) NOT NULL,
    issue_context_hash CHAR(64) NOT NULL,
    reason TEXT NOT NULL,
    prompt_version VARCHAR(50) NOT NULL,
    model VARCHAR(100),
    source VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_persona_issue_recommendation_reasons_context
        UNIQUE (
            persona_id,
            issue_id,
            persona_snapshot_hash,
            issue_context_hash,
            prompt_version
        )
);

CREATE INDEX IF NOT EXISTS ix_persona_issue_recommendation_reasons_issue_id
    ON persona_issue_recommendation_reasons (issue_id);

CREATE INDEX IF NOT EXISTS ix_persona_issue_recommendation_reasons_updated_at
    ON persona_issue_recommendation_reasons (updated_at DESC);
