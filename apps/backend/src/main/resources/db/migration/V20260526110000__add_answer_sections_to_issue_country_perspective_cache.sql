ALTER TABLE issue_country_perspective_cache
    ADD COLUMN IF NOT EXISTS answer_sections JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE issue_country_perspective_cache
SET answer_sections = jsonb_build_array(
    jsonb_build_object(
        'kind', 'CONCLUSION',
        'label', '결론',
        'content', answer_text
    )
)
WHERE answer_sections = '[]'::jsonb
  AND NULLIF(BTRIM(answer_text), '') IS NOT NULL;
