UPDATE pipeline_runs
SET run_at = DATE_TRUNC('hour', run_at)
WHERE run_at <> DATE_TRUNC('hour', run_at)
  AND NOT EXISTS (
      SELECT 1
      FROM pipeline_runs existing
      WHERE existing.id <> pipeline_runs.id
        AND existing.run_at = DATE_TRUNC('hour', pipeline_runs.run_at)
  );
