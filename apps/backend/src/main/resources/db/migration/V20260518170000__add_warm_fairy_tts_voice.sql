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
VALUES (
    'ELEVENLABS',
    'voice_3',
    'udEHWRfWha7Rxfqn6PDY',
    '따뜻한 보니 목소리',
    '부드럽고 다정하게 안내하는 한국어 여성 음성',
    3,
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
