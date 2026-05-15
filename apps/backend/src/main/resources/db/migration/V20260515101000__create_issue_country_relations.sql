/* =========================================================
   Issue-country relation MVP
   ========================================================= */

CREATE TABLE IF NOT EXISTS country_aliases (
    id BIGSERIAL PRIMARY KEY,
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
    alias VARCHAR(150) NOT NULL,
    normalized_alias VARCHAR(150) NOT NULL,
    language_code VARCHAR(10) NOT NULL DEFAULT 'und',
    alias_type VARCHAR(30) NOT NULL DEFAULT 'COMMON'
        CHECK (
            alias_type IN (
                'OFFICIAL',
                'COMMON',
                'ABBREVIATION',
                'DEMONYM',
                'CAPITAL',
                'ALTERNATIVE'
            )
        ),
    weight NUMERIC(5, 4) NOT NULL DEFAULT 1.0
        CHECK (weight >= 0 AND weight <= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (country_id, normalized_alias, language_code, alias_type)
);

CREATE INDEX IF NOT EXISTS idx_country_aliases_normalized_alias
    ON country_aliases (normalized_alias);

CREATE INDEX IF NOT EXISTS idx_country_aliases_country_id
    ON country_aliases (country_id);

CREATE TABLE IF NOT EXISTS issue_countries (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'MENTIONED'
        CHECK (role IN ('PRIMARY', 'AFFECTED', 'MENTIONED')),
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    evidence_article_count INT NOT NULL DEFAULT 0,
    source_count INT NOT NULL DEFAULT 0,
    evidence_type VARCHAR(20) NOT NULL DEFAULT 'EXPLICIT'
        CHECK (evidence_type IN ('EXPLICIT', 'INFERRED', 'MIXED')),
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (issue_id, country_id)
);

CREATE INDEX IF NOT EXISTS idx_issue_countries_issue_id_score
    ON issue_countries (issue_id, score DESC);

CREATE INDEX IF NOT EXISTS idx_issue_countries_country_id
    ON issue_countries (country_id, issue_id);

WITH ranked_article_countries AS (
    SELECT
        ctid,
        ROW_NUMBER() OVER (
            PARTITION BY article_id, country_id
            ORDER BY
                score DESC,
                CASE role
                    WHEN 'PRIMARY' THEN 0
                    WHEN 'AFFECTED' THEN 1
                    ELSE 2
                END
        ) AS row_rank
    FROM article_countries
)
DELETE FROM article_countries
USING ranked_article_countries
WHERE article_countries.ctid = ranked_article_countries.ctid
  AND ranked_article_countries.row_rank > 1;

ALTER TABLE article_countries
    DROP CONSTRAINT IF EXISTS article_countries_pkey;

ALTER TABLE article_countries
    ADD PRIMARY KEY (article_id, country_id);

INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES
    ('KR', 'KOR', '대한민국', 'South Korea', 'East Asia', TRUE),
    ('US', 'USA', '미국', 'United States', 'North America', TRUE),
    ('JP', 'JPN', '일본', 'Japan', 'East Asia', TRUE),
    ('SA', 'SAU', '사우디아라비아', 'Saudi Arabia', 'Middle East', TRUE),
    ('CN', 'CHN', '중국', 'China', 'East Asia', FALSE),
    ('KP', 'PRK', '북한', 'North Korea', 'East Asia', FALSE),
    ('RU', 'RUS', '러시아', 'Russia', 'Europe/Asia', FALSE),
    ('IR', 'IRN', '이란', 'Iran', 'Middle East', FALSE),
    ('IL', 'ISR', '이스라엘', 'Israel', 'Middle East', FALSE),
    ('TW', 'TWN', '대만', 'Taiwan', 'East Asia', FALSE)
ON CONFLICT (iso3) DO UPDATE
SET
    iso2 = EXCLUDED.iso2,
    name_ko = EXCLUDED.name_ko,
    name_en = EXCLUDED.name_en,
    region_name = EXCLUDED.region_name,
    is_active = EXCLUDED.is_active;

WITH alias_seed (iso3, alias, normalized_alias, language_code, alias_type, weight) AS (
    VALUES
        ('KOR', '대한민국', '대한민국', 'ko', 'OFFICIAL', 1.0),
        ('KOR', '한국', '한국', 'ko', 'COMMON', 1.0),
        ('KOR', 'South Korea', 'south korea', 'en', 'OFFICIAL', 1.0),
        ('KOR', 'Korea', 'korea', 'en', 'COMMON', 0.65),
        ('KOR', 'Korean', 'korean', 'en', 'DEMONYM', 0.55),
        ('KOR', 'Seoul', 'seoul', 'en', 'CAPITAL', 0.5),
        ('USA', '미국', '미국', 'ko', 'COMMON', 1.0),
        ('USA', 'USA', 'usa', 'en', 'ABBREVIATION', 1.0),
        ('USA', 'U.S.', 'u s', 'en', 'ABBREVIATION', 0.95),
        ('USA', 'United States', 'united states', 'en', 'OFFICIAL', 1.0),
        ('USA', 'America', 'america', 'en', 'COMMON', 0.7),
        ('USA', 'American', 'american', 'en', 'DEMONYM', 0.55),
        ('USA', 'Washington', 'washington', 'en', 'CAPITAL', 0.35),
        ('JPN', '일본', '일본', 'ko', 'COMMON', 1.0),
        ('JPN', 'Japan', 'japan', 'en', 'OFFICIAL', 1.0),
        ('JPN', 'Japanese', 'japanese', 'en', 'DEMONYM', 0.55),
        ('JPN', 'Tokyo', 'tokyo', 'en', 'CAPITAL', 0.45),
        ('SAU', '사우디아라비아', '사우디아라비아', 'ko', 'OFFICIAL', 1.0),
        ('SAU', '사우디', '사우디', 'ko', 'COMMON', 0.9),
        ('SAU', 'Saudi Arabia', 'saudi arabia', 'en', 'OFFICIAL', 1.0),
        ('SAU', 'Saudi', 'saudi', 'en', 'COMMON', 0.85),
        ('SAU', 'Riyadh', 'riyadh', 'en', 'CAPITAL', 0.45),
        ('CHN', '중국', '중국', 'ko', 'COMMON', 1.0),
        ('CHN', 'China', 'china', 'en', 'OFFICIAL', 1.0),
        ('CHN', 'Chinese', 'chinese', 'en', 'DEMONYM', 0.6),
        ('CHN', 'Beijing', 'beijing', 'en', 'CAPITAL', 0.5),
        ('PRK', '북한', '북한', 'ko', 'COMMON', 1.0),
        ('PRK', 'North Korea', 'north korea', 'en', 'OFFICIAL', 1.0),
        ('PRK', 'DPRK', 'dprk', 'en', 'ABBREVIATION', 0.95),
        ('PRK', 'Pyongyang', 'pyongyang', 'en', 'CAPITAL', 0.55),
        ('RUS', '러시아', '러시아', 'ko', 'COMMON', 1.0),
        ('RUS', 'Russia', 'russia', 'en', 'OFFICIAL', 1.0),
        ('RUS', 'Russian', 'russian', 'en', 'DEMONYM', 0.6),
        ('RUS', 'Moscow', 'moscow', 'en', 'CAPITAL', 0.45),
        ('IRN', '이란', '이란', 'ko', 'COMMON', 1.0),
        ('IRN', 'Iran', 'iran', 'en', 'OFFICIAL', 1.0),
        ('IRN', 'Iranian', 'iranian', 'en', 'DEMONYM', 0.6),
        ('IRN', 'Tehran', 'tehran', 'en', 'CAPITAL', 0.5),
        ('ISR', '이스라엘', '이스라엘', 'ko', 'COMMON', 1.0),
        ('ISR', 'Israel', 'israel', 'en', 'OFFICIAL', 1.0),
        ('ISR', 'Israeli', 'israeli', 'en', 'DEMONYM', 0.6),
        ('ISR', 'Jerusalem', 'jerusalem', 'en', 'CAPITAL', 0.4),
        ('TWN', '대만', '대만', 'ko', 'COMMON', 1.0),
        ('TWN', 'Taiwan', 'taiwan', 'en', 'OFFICIAL', 1.0),
        ('TWN', 'Taiwanese', 'taiwanese', 'en', 'DEMONYM', 0.6),
        ('TWN', 'Taipei', 'taipei', 'en', 'CAPITAL', 0.45)
)
INSERT INTO country_aliases (
    country_id,
    alias,
    normalized_alias,
    language_code,
    alias_type,
    weight
)
SELECT
    countries.id,
    alias_seed.alias,
    alias_seed.normalized_alias,
    alias_seed.language_code,
    alias_seed.alias_type,
    alias_seed.weight
FROM alias_seed
JOIN countries ON countries.iso3 = alias_seed.iso3
ON CONFLICT (country_id, normalized_alias, language_code, alias_type) DO UPDATE
SET
    alias = EXCLUDED.alias,
    weight = EXCLUDED.weight,
    updated_at = NOW();
