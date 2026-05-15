INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES
    ('NL', 'NLD', '네덜란드', 'Netherlands', 'Europe', FALSE),
    ('VN', 'VNM', '베트남', 'Vietnam', 'Southeast Asia', FALSE),
    ('IN', 'IND', '인도', 'India', 'South Asia', FALSE),
    ('DE', 'DEU', '독일', 'Germany', 'Europe', FALSE)
ON CONFLICT (iso3) DO UPDATE
SET
    iso2 = EXCLUDED.iso2,
    name_ko = EXCLUDED.name_ko,
    name_en = EXCLUDED.name_en,
    region_name = EXCLUDED.region_name,
    is_active = EXCLUDED.is_active;

WITH alias_seed (iso3, alias, normalized_alias, language_code, alias_type, weight) AS (
    VALUES
        ('NLD', '네덜란드', '네덜란드', 'ko', 'COMMON', 1.0),
        ('NLD', 'Netherlands', 'netherlands', 'en', 'OFFICIAL', 1.0),
        ('NLD', 'Dutch', 'dutch', 'en', 'DEMONYM', 0.45),
        ('NLD', 'ASML', 'asml', 'en', 'ALTERNATIVE', 0.75),
        ('VNM', '베트남', '베트남', 'ko', 'COMMON', 1.0),
        ('VNM', 'Vietnam', 'vietnam', 'en', 'OFFICIAL', 1.0),
        ('VNM', 'Vietnamese', 'vietnamese', 'en', 'DEMONYM', 0.55),
        ('IND', '인도', '인도', 'ko', 'COMMON', 1.0),
        ('IND', 'India', 'india', 'en', 'OFFICIAL', 1.0),
        ('IND', 'Indian', 'indian', 'en', 'DEMONYM', 0.5),
        ('DEU', '독일', '독일', 'ko', 'COMMON', 1.0),
        ('DEU', 'Germany', 'germany', 'en', 'OFFICIAL', 1.0),
        ('DEU', 'German', 'german', 'en', 'DEMONYM', 0.5)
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
