CREATE TABLE IF NOT EXISTS user_onboarding_embeddings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    embedding VECTOR(384) NOT NULL,
    embedding_text TEXT NOT NULL,
    embedding_hash CHAR(64) NOT NULL,
    embedding_version VARCHAR(50) NOT NULL,
    embedding_model VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
