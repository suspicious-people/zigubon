CREATE TABLE IF NOT EXISTS tts_voice_options (
    id BIGSERIAL PRIMARY KEY,
    provider VARCHAR(30) NOT NULL,
    voice_key VARCHAR(40) NOT NULL,
    provider_voice_id VARCHAR(120) NOT NULL,
    display_name_ko VARCHAR(100) NOT NULL,
    description_ko VARCHAR(255),
    sort_order INT NOT NULL DEFAULT 0,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_tts_voice_options_voice_key
    ON tts_voice_options (voice_key);

CREATE UNIQUE INDEX IF NOT EXISTS ux_tts_voice_options_provider_voice_id
    ON tts_voice_options (provider, provider_voice_id);

CREATE UNIQUE INDEX IF NOT EXISTS ux_tts_voice_options_single_default
    ON tts_voice_options (is_default)
    WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS ix_tts_voice_options_active_sort
    ON tts_voice_options (is_active, sort_order, id);

CREATE TABLE IF NOT EXISTS user_tts_voice_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    voice_option_id BIGINT NOT NULL REFERENCES tts_voice_options(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_user_tts_voice_preferences_voice_option_id
    ON user_tts_voice_preferences (voice_option_id);

INSERT INTO tts_voice_options (
    provider,
    voice_key,
    provider_voice_id,
    display_name_ko,
    description_ko,
    sort_order,
    is_default,
    is_active
)
VALUES
    (
        'ELEVENLABS',
        'voice_1',
        'joJMvCsY4G8DvHrh7gev',
        '발랄하고 친절한 목소리',
        '밝고 편안하게 안내하는 기본 음성',
        1,
        TRUE,
        TRUE
    ),
    (
        'ELEVENLABS',
        'voice_2',
        'QPFsEL6IBxlT15xfiD6C',
        '아나운서 목소리',
        '차분하고 또렷하게 전달하는 음성',
        2,
        FALSE,
        TRUE
    )
ON CONFLICT (voice_key) DO UPDATE
SET
    provider = EXCLUDED.provider,
    provider_voice_id = EXCLUDED.provider_voice_id,
    display_name_ko = EXCLUDED.display_name_ko,
    description_ko = EXCLUDED.description_ko,
    sort_order = EXCLUDED.sort_order,
    is_default = EXCLUDED.is_default,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();
