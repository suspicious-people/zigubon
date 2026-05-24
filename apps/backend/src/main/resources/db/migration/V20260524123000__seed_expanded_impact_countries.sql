INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES
    ('GB', 'GBR', '영국', 'United Kingdom', 'Europe', FALSE),
    ('BR', 'BRA', '브라질', 'Brazil', 'South America', FALSE),
    ('AU', 'AUS', '오스트레일리아', 'Australia', 'Oceania', FALSE),
    ('NO', 'NOR', '노르웨이', 'Norway', 'Europe', FALSE),
    ('EG', 'EGY', '이집트', 'Egypt', 'North Africa', FALSE)
ON CONFLICT (iso3) DO UPDATE
SET
    iso2 = EXCLUDED.iso2,
    name_ko = EXCLUDED.name_ko,
    name_en = EXCLUDED.name_en,
    region_name = EXCLUDED.region_name;

WITH alias_seed (iso3, alias, normalized_alias, language_code, alias_type, weight) AS (
    VALUES
        ('GBR', '영국', '영국', 'ko', 'COMMON', 1.0),
        ('GBR', 'United Kingdom', 'united kingdom', 'en', 'OFFICIAL', 1.0),
        ('GBR', 'UK', 'uk', 'en', 'ABBREVIATION', 0.95),
        ('GBR', 'Britain', 'britain', 'en', 'COMMON', 0.75),
        ('BRA', '브라질', '브라질', 'ko', 'COMMON', 1.0),
        ('BRA', 'Brazil', 'brazil', 'en', 'OFFICIAL', 1.0),
        ('BRA', 'Brazilian', 'brazilian', 'en', 'DEMONYM', 0.55),
        ('AUS', '오스트레일리아', '오스트레일리아', 'ko', 'OFFICIAL', 1.0),
        ('AUS', '호주', '호주', 'ko', 'COMMON', 1.0),
        ('AUS', 'Australia', 'australia', 'en', 'OFFICIAL', 1.0),
        ('AUS', 'Australian', 'australian', 'en', 'DEMONYM', 0.55),
        ('NOR', '노르웨이', '노르웨이', 'ko', 'COMMON', 1.0),
        ('NOR', 'Norway', 'norway', 'en', 'OFFICIAL', 1.0),
        ('NOR', 'Norwegian', 'norwegian', 'en', 'DEMONYM', 0.55),
        ('EGY', '이집트', '이집트', 'ko', 'COMMON', 1.0),
        ('EGY', 'Egypt', 'egypt', 'en', 'OFFICIAL', 1.0),
        ('EGY', 'Egyptian', 'egyptian', 'en', 'DEMONYM', 0.55),
        ('EGY', 'Suez', 'suez', 'en', 'ALTERNATIVE', 0.75),
        ('EGY', '수에즈', '수에즈', 'ko', 'ALTERNATIVE', 0.75)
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

INSERT INTO country_perspective_search_countries (
    country_id,
    search_lang,
    brave_country_code,
    is_enabled,
    sort_order
)
SELECT
    countries.id,
    'ar',
    'EG',
    TRUE,
    460
FROM countries
WHERE countries.iso3 = 'EGY'
ON CONFLICT (country_id) DO UPDATE
SET
    search_lang = EXCLUDED.search_lang,
    brave_country_code = EXCLUDED.brave_country_code,
    is_enabled = EXCLUDED.is_enabled,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();
