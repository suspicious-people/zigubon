ALTER TABLE issue_summaries
  ADD COLUMN IF NOT EXISTS fallback_type VARCHAR(40);

UPDATE issue_summaries
SET fallback_type = 'NORMAL'
WHERE fallback_type IS NULL
   OR fallback_type NOT IN ('NORMAL', 'EXTRACTIVE_FALLBACK', 'EMPTY_FALLBACK');

ALTER TABLE issue_summaries
  ALTER COLUMN fallback_type SET DEFAULT 'NORMAL';

ALTER TABLE issue_summaries
  ALTER COLUMN fallback_type SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'issue_summaries_fallback_type_check'
  ) THEN
    ALTER TABLE issue_summaries
      ADD CONSTRAINT issue_summaries_fallback_type_check
      CHECK (fallback_type IN ('NORMAL', 'EXTRACTIVE_FALLBACK', 'EMPTY_FALLBACK'));
  END IF;
END $$;
