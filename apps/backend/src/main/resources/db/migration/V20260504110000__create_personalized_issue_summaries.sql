CREATE TABLE IF NOT EXISTS personalized_issue_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    onboarding_hash CHAR(64) NOT NULL,
    content TEXT NOT NULL,
    prompt_version VARCHAR(50) NOT NULL DEFAULT 'v1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_personalized_issue_summaries_issue_onboarding_prompt
        UNIQUE (issue_id, onboarding_hash, prompt_version)
);
