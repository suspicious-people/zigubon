CREATE TABLE IF NOT EXISTS country_perspective_search_countries (
    country_id BIGINT PRIMARY KEY REFERENCES countries (id) ON DELETE CASCADE,
    search_lang VARCHAR(16) NOT NULL DEFAULT 'en',
    brave_country_code VARCHAR(2),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_country_perspective_search_enabled
    ON country_perspective_search_countries (is_enabled, sort_order, country_id);

INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES
    ('AR', 'ARG', '아르헨티나', 'Argentina', 'South America', FALSE),
    ('AU', 'AUS', '호주', 'Australia', 'Oceania', FALSE),
    ('AT', 'AUT', '오스트리아', 'Austria', 'Europe', FALSE),
    ('BE', 'BEL', '벨기에', 'Belgium', 'Europe', FALSE),
    ('BR', 'BRA', '브라질', 'Brazil', 'South America', FALSE),
    ('CA', 'CAN', '캐나다', 'Canada', 'North America', FALSE),
    ('CL', 'CHL', '칠레', 'Chile', 'South America', FALSE),
    ('DK', 'DNK', '덴마크', 'Denmark', 'Europe', FALSE),
    ('FI', 'FIN', '핀란드', 'Finland', 'Europe', FALSE),
    ('FR', 'FRA', '프랑스', 'France', 'Europe', FALSE),
    ('GB', 'GBR', '영국', 'United Kingdom', 'Europe', FALSE),
    ('GR', 'GRC', '그리스', 'Greece', 'Europe', FALSE),
    ('HK', 'HKG', '홍콩', 'Hong Kong', 'East Asia', FALSE),
    ('ID', 'IDN', '인도네시아', 'Indonesia', 'Southeast Asia', FALSE),
    ('IT', 'ITA', '이탈리아', 'Italy', 'Europe', FALSE),
    ('MY', 'MYS', '말레이시아', 'Malaysia', 'Southeast Asia', FALSE),
    ('MX', 'MEX', '멕시코', 'Mexico', 'North America', FALSE),
    ('NZ', 'NZL', '뉴질랜드', 'New Zealand', 'Oceania', FALSE),
    ('NO', 'NOR', '노르웨이', 'Norway', 'Europe', FALSE),
    ('PL', 'POL', '폴란드', 'Poland', 'Europe', FALSE),
    ('PT', 'PRT', '포르투갈', 'Portugal', 'Europe', FALSE),
    ('PH', 'PHL', '필리핀', 'Philippines', 'Southeast Asia', FALSE),
    ('SG', 'SGP', '싱가포르', 'Singapore', 'Southeast Asia', FALSE),
    ('ZA', 'ZAF', '남아프리카공화국', 'South Africa', 'Africa', FALSE),
    ('ES', 'ESP', '스페인', 'Spain', 'Europe', FALSE),
    ('SE', 'SWE', '스웨덴', 'Sweden', 'Europe', FALSE),
    ('CH', 'CHE', '스위스', 'Switzerland', 'Europe', FALSE),
    ('TR', 'TUR', '튀르키예', 'Turkey', 'Middle East/Europe', FALSE),
    ('MM', 'MMR', '미얀마', 'Myanmar', 'Southeast Asia', FALSE),
    ('VU', 'VUT', '바누아투', 'Vanuatu', 'Oceania', FALSE),
    ('BS', 'BHS', '바하마', 'Bahamas', 'Caribbean', FALSE)
ON CONFLICT (iso3) DO UPDATE
SET
    iso2 = EXCLUDED.iso2,
    name_ko = EXCLUDED.name_ko,
    name_en = EXCLUDED.name_en,
    region_name = EXCLUDED.region_name;

WITH perspective_seed (iso3, search_lang, brave_country_code, sort_order) AS (
    VALUES
        ('USA', 'en', 'US', 10),
        ('KOR', 'ko', 'KR', 20),
        ('JPN', 'jp', 'JP', 30),
        ('CHN', 'zh-hans', 'CN', 40),
        ('TWN', 'zh-hant', 'TW', 50),
        ('GBR', 'en', 'GB', 60),
        ('FRA', 'fr', 'FR', 70),
        ('DEU', 'de', 'DE', 80),
        ('IND', 'en', 'IN', 90),
        ('SAU', 'ar', 'SA', 100),
        ('IRN', 'en', NULL, 110),
        ('ISR', 'he', NULL, 120),
        ('RUS', 'ru', 'RU', 130),
        ('NLD', 'nl', 'NL', 140),
        ('VNM', 'vi', NULL, 150),
        ('PRK', 'ko', NULL, 160),
        ('ARG', 'es', 'AR', 170),
        ('AUS', 'en', 'AU', 180),
        ('AUT', 'de', 'AT', 190),
        ('BEL', 'nl', 'BE', 200),
        ('BRA', 'pt-br', 'BR', 210),
        ('CAN', 'en', 'CA', 220),
        ('CHL', 'es', 'CL', 230),
        ('DNK', 'da', 'DK', 240),
        ('FIN', 'fi', 'FI', 250),
        ('GRC', 'en', 'GR', 260),
        ('HKG', 'zh-hant', 'HK', 270),
        ('IDN', 'en', 'ID', 280),
        ('ITA', 'it', 'IT', 290),
        ('MYS', 'en', 'MY', 300),
        ('MEX', 'es', 'MX', 310),
        ('NZL', 'en', 'NZ', 320),
        ('NOR', 'nb', 'NO', 330),
        ('POL', 'pl', 'PL', 340),
        ('PRT', 'pt-pt', 'PT', 350),
        ('PHL', 'en', 'PH', 360),
        ('SGP', 'en', 'SG', 370),
        ('ZAF', 'en', 'ZA', 380),
        ('ESP', 'es', 'ES', 390),
        ('SWE', 'sv', 'SE', 400),
        ('CHE', 'de', 'CH', 410),
        ('TUR', 'tr', 'TR', 420),
        ('MMR', 'en', NULL, 430),
        ('VUT', 'en', NULL, 440),
        ('BHS', 'en', NULL, 450)
)
INSERT INTO country_perspective_search_countries (
    country_id,
    search_lang,
    brave_country_code,
    is_enabled,
    sort_order
)
SELECT
    countries.id,
    perspective_seed.search_lang,
    perspective_seed.brave_country_code,
    TRUE,
    perspective_seed.sort_order
FROM perspective_seed
JOIN countries ON countries.iso3 = perspective_seed.iso3
ON CONFLICT (country_id) DO UPDATE
SET
    search_lang = EXCLUDED.search_lang,
    brave_country_code = EXCLUDED.brave_country_code,
    is_enabled = EXCLUDED.is_enabled,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();
