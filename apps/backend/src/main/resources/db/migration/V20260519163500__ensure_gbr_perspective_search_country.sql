INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES ('GB', 'GBR', '영국', 'United Kingdom', 'Europe', FALSE)
ON CONFLICT (iso3) DO UPDATE
SET
    iso2 = EXCLUDED.iso2,
    name_ko = EXCLUDED.name_ko,
    name_en = EXCLUDED.name_en,
    region_name = EXCLUDED.region_name;

INSERT INTO country_perspective_search_countries (
    country_id,
    search_lang,
    brave_country_code,
    is_enabled,
    sort_order
)
SELECT
    countries.id,
    'en',
    'GB',
    TRUE,
    60
FROM countries
WHERE countries.iso3 = 'GBR'
ON CONFLICT (country_id) DO UPDATE
SET
    search_lang = EXCLUDED.search_lang,
    brave_country_code = EXCLUDED.brave_country_code,
    is_enabled = EXCLUDED.is_enabled,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();
