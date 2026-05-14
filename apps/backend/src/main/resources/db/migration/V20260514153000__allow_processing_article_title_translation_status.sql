ALTER TABLE articles
  DROP CONSTRAINT IF EXISTS chk_articles_title_translation_status;

UPDATE articles
SET title_translation_status = 'PENDING'
WHERE title_translation_status IS NULL
   OR title_translation_status NOT IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'SKIPPED');

ALTER TABLE articles
  ADD CONSTRAINT chk_articles_title_translation_status
  CHECK (title_translation_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'SKIPPED'));

DROP INDEX IF EXISTS idx_articles_title_translation_status;

CREATE INDEX IF NOT EXISTS idx_articles_title_translation_status
  ON articles (title_translation_status)
  WHERE title_translation_status IN ('PENDING', 'PROCESSING', 'FAILED');
