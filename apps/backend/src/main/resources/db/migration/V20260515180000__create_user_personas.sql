CREATE TABLE IF NOT EXISTS user_personas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    perspective_type VARCHAR(20) NOT NULL
        CHECK (perspective_type IN ('PERSON', 'COMPANY')),
    explanation_level VARCHAR(20) NOT NULL DEFAULT 'GENERAL'
        CHECK (explanation_level IN ('EASY', 'GENERAL')),
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, name)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_user_personas_default
    ON user_personas (user_id)
    WHERE is_default = TRUE;

CREATE TABLE IF NOT EXISTS person_persona_profiles (
    persona_id UUID PRIMARY KEY REFERENCES user_personas(id) ON DELETE CASCADE,
    age_group VARCHAR(20)
        CHECK (age_group IN ('TEENS', '20S', '30S', '40S', '50S', '60S_PLUS')),
    career_status VARCHAR(30) NOT NULL CHECK (
        career_status IN (
            'STUDENT',
            'JOB_SEEKER',
            'EMPLOYED',
            'FREELANCER',
            'SELF_EMPLOYED',
            'STARTUP_PREPARING',
            'STARTUP_EMPLOYEE',
            'UNEMPLOYED',
            'ON_LEAVE',
            'CAREER_TRANSITION',
            'CAREGIVING_HOMEMAKER',
            'RETIRED',
            'OTHER'
        )
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_persona_profiles (
    persona_id UUID PRIMARY KEY REFERENCES user_personas(id) ON DELETE CASCADE,
    company_context TEXT NOT NULL,
    context_hash CHAR(64) NOT NULL,
    extracted_keywords TEXT[],
    extracted_context JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS persona_job_categories (
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    job_category_id BIGINT NOT NULL REFERENCES job_categories(id) ON DELETE CASCADE,
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (persona_id, job_category_id)
);

CREATE TABLE IF NOT EXISTS persona_asset_topics (
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (persona_id, topic_id)
);

CREATE TABLE IF NOT EXISTS persona_interest_topics (
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (persona_id, topic_id)
);

CREATE TABLE IF NOT EXISTS persona_embeddings (
    persona_id UUID PRIMARY KEY REFERENCES user_personas(id) ON DELETE CASCADE,
    embedding VECTOR(384) NOT NULL,
    embedding_text TEXT NOT NULL,
    embedding_hash CHAR(64) NOT NULL,
    embedding_version VARCHAR(50) NOT NULL,
    embedding_model VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS persona_issue_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    persona_snapshot_hash CHAR(64) NOT NULL,
    content TEXT NOT NULL,
    prompt_version VARCHAR(50) NOT NULL DEFAULT 'persona_v1',
    model VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_persona_issue_summaries_persona_issue_snapshot_prompt
        UNIQUE (persona_id, issue_id, persona_snapshot_hash, prompt_version)
);

CREATE INDEX IF NOT EXISTS idx_persona_job_categories_job_category_id
    ON persona_job_categories (job_category_id, persona_id);

CREATE INDEX IF NOT EXISTS idx_persona_interest_topics_topic_id
    ON persona_interest_topics (topic_id, persona_id);

CREATE INDEX IF NOT EXISTS idx_persona_asset_topics_topic_id
    ON persona_asset_topics (topic_id, persona_id);

CREATE INDEX IF NOT EXISTS idx_persona_issue_summaries_issue_id
    ON persona_issue_summaries (issue_id);

INSERT INTO user_personas (
    user_id,
    name,
    perspective_type,
    explanation_level,
    is_default,
    is_active,
    created_at,
    updated_at
)
SELECT
    user_profiles.user_id,
    '내 관점',
    'PERSON',
    user_profiles.explanation_level,
    TRUE,
    TRUE,
    user_profiles.created_at,
    user_profiles.updated_at
FROM user_profiles
ON CONFLICT (user_id, name) DO NOTHING;

INSERT INTO person_persona_profiles (
    persona_id,
    age_group,
    career_status,
    created_at,
    updated_at
)
SELECT
    user_personas.id,
    user_profiles.age_group,
    user_profiles.career_status,
    user_profiles.created_at,
    user_profiles.updated_at
FROM user_profiles
JOIN user_personas
  ON user_personas.user_id = user_profiles.user_id
 AND user_personas.name = '내 관점'
 AND user_personas.perspective_type = 'PERSON'
ON CONFLICT (persona_id) DO NOTHING;

INSERT INTO persona_job_categories (
    persona_id,
    job_category_id,
    created_at
)
SELECT
    user_personas.id,
    user_job_categories.job_category_id,
    user_job_categories.created_at
FROM user_job_categories
JOIN user_personas
  ON user_personas.user_id = user_job_categories.user_id
 AND user_personas.name = '내 관점'
 AND user_personas.perspective_type = 'PERSON'
ON CONFLICT (persona_id, job_category_id) DO NOTHING;

INSERT INTO persona_interest_topics (
    persona_id,
    topic_id,
    created_at
)
SELECT
    user_personas.id,
    user_interest_topics.topic_id,
    user_interest_topics.created_at
FROM user_interest_topics
JOIN user_personas
  ON user_personas.user_id = user_interest_topics.user_id
 AND user_personas.name = '내 관점'
 AND user_personas.perspective_type = 'PERSON'
ON CONFLICT (persona_id, topic_id) DO NOTHING;

INSERT INTO persona_asset_topics (
    persona_id,
    topic_id,
    created_at
)
SELECT
    user_personas.id,
    user_asset_topics.topic_id,
    user_asset_topics.created_at
FROM user_asset_topics
JOIN user_personas
  ON user_personas.user_id = user_asset_topics.user_id
 AND user_personas.name = '내 관점'
 AND user_personas.perspective_type = 'PERSON'
ON CONFLICT (persona_id, topic_id) DO NOTHING;

INSERT INTO persona_embeddings (
    persona_id,
    embedding,
    embedding_text,
    embedding_hash,
    embedding_version,
    embedding_model,
    created_at,
    updated_at
)
SELECT
    user_personas.id,
    user_onboarding_embeddings.embedding,
    user_onboarding_embeddings.embedding_text,
    user_onboarding_embeddings.embedding_hash,
    user_onboarding_embeddings.embedding_version,
    user_onboarding_embeddings.embedding_model,
    user_onboarding_embeddings.created_at,
    user_onboarding_embeddings.updated_at
FROM user_onboarding_embeddings
JOIN user_personas
  ON user_personas.user_id = user_onboarding_embeddings.user_id
 AND user_personas.name = '내 관점'
 AND user_personas.perspective_type = 'PERSON'
ON CONFLICT (persona_id) DO NOTHING;
