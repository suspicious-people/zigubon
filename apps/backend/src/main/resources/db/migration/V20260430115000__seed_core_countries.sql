/* =========================================================
   Seed core countries used by the news globe MVP
   ========================================================= */

INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES
    ('KR', 'KOR', '대한민국', 'South Korea', 'East Asia', TRUE),
    ('GB', 'GBR', '영국', 'United Kingdom', 'Europe', TRUE),
    ('US', 'USA', '미국', 'United States', 'North America', TRUE),
    ('JP', 'JPN', '일본', 'Japan', 'East Asia', TRUE)
ON CONFLICT (iso3) DO UPDATE
SET
    iso2 = EXCLUDED.iso2,
    name_ko = EXCLUDED.name_ko,
    name_en = EXCLUDED.name_en,
    region_name = EXCLUDED.region_name,
    is_active = EXCLUDED.is_active;
