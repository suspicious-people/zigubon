CREATE TABLE IF NOT EXISTS tts_audio_caches (
    id BIGSERIAL PRIMARY KEY,
    cache_key CHAR(64) NOT NULL,
    input_text TEXT NOT NULL,
    normalized_input TEXT NOT NULL,
    model VARCHAR(80) NOT NULL,
    voice VARCHAR(40) NOT NULL,
    response_format VARCHAR(20) NOT NULL,
    instructions TEXT,
    content_type VARCHAR(80) NOT NULL,
    object_key VARCHAR(500) NOT NULL,
    file_url TEXT NOT NULL,
    byte_size BIGINT NOT NULL,
    hit_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_tts_audio_caches_cache_key
    ON tts_audio_caches (cache_key);

CREATE INDEX IF NOT EXISTS ix_tts_audio_caches_created_at
    ON tts_audio_caches (created_at);
