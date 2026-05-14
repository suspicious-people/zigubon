ALTER TABLE articles
  ADD COLUMN IF NOT EXISTS title_translation_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS title_translation_failure_reason VARCHAR(80),
  ADD COLUMN IF NOT EXISTS title_translation_failure_detail TEXT,
  ADD COLUMN IF NOT EXISTS title_translation_updated_at TIMESTAMPTZ;

ALTER TABLE articles
  DROP CONSTRAINT IF EXISTS chk_articles_title_translation_status;

WITH article_title_translation_quality AS (
  SELECT
    id,
    COALESCE(LOWER(original_language), '') = 'ko'
      OR original_title ~ '[가-힣]' AS is_korean_original,
    NULLIF(BTRIM(translated_title_ko), '') IS NOT NULL
      AND translated_title_ko ~ '[가-힣]'
      AND translated_title_ko !~ '[ぁ-ゟ゠-ヿ؀-ۿ]'
      AND (
        cjk_non_abbreviation_count < 4
        OR cjk_non_abbreviation_count * 4 < GREATEST(compact_title_length, 1)
      ) AS has_valid_translation
  FROM (
    SELECT
      id,
      original_language,
      original_title,
      translated_title_ko,
      LENGTH(
        REGEXP_REPLACE(
          REGEXP_REPLACE(COALESCE(translated_title_ko, ''), '[^一-龯]', '', 'g'),
          '[美中日北]',
          '',
          'g'
        )
      ) AS cjk_non_abbreviation_count,
      LENGTH(
        REGEXP_REPLACE(COALESCE(translated_title_ko, ''), '[[:space:]]+', '', 'g')
      ) AS compact_title_length
    FROM articles
  ) AS article_title_features
)
UPDATE articles
SET
  title_translation_status = CASE
    WHEN article_title_translation_quality.is_korean_original THEN 'SKIPPED'
    WHEN article_title_translation_quality.has_valid_translation THEN 'COMPLETED'
    WHEN articles.title_translation_status = 'FAILED' THEN 'FAILED'
    ELSE 'PENDING'
  END,
  title_translation_failure_reason = CASE
    WHEN article_title_translation_quality.is_korean_original
      OR article_title_translation_quality.has_valid_translation THEN NULL
    ELSE articles.title_translation_failure_reason
  END,
  title_translation_failure_detail = CASE
    WHEN article_title_translation_quality.is_korean_original
      OR article_title_translation_quality.has_valid_translation THEN NULL
    ELSE articles.title_translation_failure_detail
  END,
  title_translation_updated_at = CASE
    WHEN article_title_translation_quality.is_korean_original
      OR article_title_translation_quality.has_valid_translation
      THEN COALESCE(articles.title_translation_updated_at, articles.updated_at, NOW())
    ELSE articles.title_translation_updated_at
  END
FROM article_title_translation_quality
WHERE articles.id = article_title_translation_quality.id
  AND articles.title_translation_status IN ('PENDING', 'READY', 'COMPLETED', 'SKIPPED', 'FAILED')
  AND articles.title_translation_failure_reason IS NULL;

UPDATE articles
SET title_translation_status = 'PENDING'
WHERE title_translation_status NOT IN ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED');

ALTER TABLE articles
  ADD CONSTRAINT chk_articles_title_translation_status
  CHECK (title_translation_status IN ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED'));

CREATE INDEX IF NOT EXISTS idx_articles_title_translation_status
  ON articles (title_translation_status)
  WHERE title_translation_status IN ('PENDING', 'FAILED');
