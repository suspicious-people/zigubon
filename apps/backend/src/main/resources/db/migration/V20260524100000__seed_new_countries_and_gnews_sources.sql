/* =========================================================
   신규 8개국 추가 및 GNews per-country 소스 등록
   - 추가 국가: 중국, 인도, 브라질, 오스트레일리아, 러시아, 영국, 노르웨이, 이집트
   - 인도(IND)는 이전 impact_countries 시드에서 is_active=FALSE로 이미 존재 → TRUE로 변경
   - 영국(GBR)은 이전 마이그레이션에서 UAE/SA로 교체됨 → 신규 추가
   ========================================================= */

INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES
    ('CN', 'CHN', '중국',          'China',          'East Asia',     TRUE),
    ('IN', 'IND', '인도',          'India',          'South Asia',    TRUE),
    ('BR', 'BRA', '브라질',        'Brazil',         'South America', TRUE),
    ('AU', 'AUS', '오스트레일리아', 'Australia',      'Oceania',       TRUE),
    ('RU', 'RUS', '러시아',        'Russia',         'Europe',        TRUE),
    ('GB', 'GBR', '영국',          'United Kingdom', 'Europe',        TRUE),
    ('NO', 'NOR', '노르웨이',      'Norway',         'Europe',        TRUE),
    ('EG', 'EGY', '이집트',        'Egypt',          'Middle East',   TRUE)
ON CONFLICT (iso3) DO UPDATE
    SET iso2        = EXCLUDED.iso2,
        name_ko     = EXCLUDED.name_ko,
        name_en     = EXCLUDED.name_en,
        region_name = EXCLUDED.region_name,
        is_active   = EXCLUDED.is_active;

/* 기존 gnews.io(사우디) 소스에 home_country_id 설정 */
UPDATE news_sources
SET home_country_id = (SELECT id FROM countries WHERE iso2 = 'SA' LIMIT 1)
WHERE domain = 'gnews.io'
  AND home_country_id IS NULL;

/* GNews per-country 소스 등록 */
INSERT INTO news_sources (name, domain, home_country_id, language_code, ingest_type, is_active)
VALUES
    ('GNews China',     'gnews.io/cn', (SELECT id FROM countries WHERE iso2 = 'CN'), 'zh', 'API', TRUE),
    ('GNews India',     'gnews.io/in', (SELECT id FROM countries WHERE iso2 = 'IN'), 'en', 'API', TRUE),
    ('GNews Brazil',    'gnews.io/br', (SELECT id FROM countries WHERE iso2 = 'BR'), 'pt', 'API', TRUE),
    ('GNews Australia', 'gnews.io/au', (SELECT id FROM countries WHERE iso2 = 'AU'), 'en', 'API', TRUE),
    ('GNews Russia',    'gnews.io/ru', (SELECT id FROM countries WHERE iso2 = 'RU'), 'ru', 'API', TRUE),
    ('GNews UK',        'gnews.io/gb', (SELECT id FROM countries WHERE iso2 = 'GB'), 'en', 'API', TRUE),
    ('GNews Norway',    'gnews.io/no', (SELECT id FROM countries WHERE iso2 = 'NO'), 'no', 'API', TRUE),
    ('GNews Egypt',     'gnews.io/eg', (SELECT id FROM countries WHERE iso2 = 'EG'), 'ar', 'API', TRUE)
ON CONFLICT (domain) DO UPDATE
    SET name            = EXCLUDED.name,
        home_country_id = EXCLUDED.home_country_id,
        language_code   = EXCLUDED.language_code,
        is_active       = EXCLUDED.is_active;
