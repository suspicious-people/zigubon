ALTER TABLE persona_issue_summaries
  ADD COLUMN IF NOT EXISTS highlight_keywords JSONB NOT NULL DEFAULT '[]'::jsonb;
