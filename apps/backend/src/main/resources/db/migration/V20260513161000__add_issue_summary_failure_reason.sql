ALTER TABLE issue_summaries
  ADD COLUMN IF NOT EXISTS failure_reason VARCHAR(80),
  ADD COLUMN IF NOT EXISTS failure_detail TEXT;
