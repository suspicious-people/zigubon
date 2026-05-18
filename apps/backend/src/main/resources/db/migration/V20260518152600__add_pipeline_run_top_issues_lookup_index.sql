CREATE INDEX IF NOT EXISTS idx_prti_country_run_rank
    ON pipeline_run_top_issues (country_id, pipeline_run_id, rank);
