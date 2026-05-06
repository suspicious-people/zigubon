ALTER TABLE topics
    ADD COLUMN IF NOT EXISTS code VARCHAR(100);

ALTER TABLE job_categories
    ADD COLUMN IF NOT EXISTS code VARCHAR(100);

ALTER TABLE user_profiles
    ADD COLUMN IF NOT EXISTS explanation_level VARCHAR(20) NOT NULL DEFAULT 'GENERAL'
        CHECK (explanation_level IN ('EASY', 'GENERAL'));

CREATE UNIQUE INDEX IF NOT EXISTS ux_topics_code
    ON topics (code)
    WHERE code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_job_categories_code
    ON job_categories (code)
    WHERE code IS NOT NULL;
