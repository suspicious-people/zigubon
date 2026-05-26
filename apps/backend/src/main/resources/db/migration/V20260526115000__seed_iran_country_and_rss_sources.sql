/* =========================================================
   이란 국가 추가 및 RSS 뉴스 소스 등록
   - 수집 소스: Tabnak (tabnak.ir), KhabarOnline (khabaronline.ir)
   - GNews는 이란(ir)을 미지원 → RSS 기반 수집으로 대체
   ========================================================= */

INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
VALUES ('IR', 'IRN', '이란', 'Iran', 'Middle East', TRUE)
ON CONFLICT (iso3) DO UPDATE
    SET iso2        = EXCLUDED.iso2,
        name_ko     = EXCLUDED.name_ko,
        name_en     = EXCLUDED.name_en,
        region_name = EXCLUDED.region_name,
        is_active   = EXCLUDED.is_active;

INSERT INTO news_sources (name, domain, home_country_id, language_code, ingest_type, is_active)
VALUES
    ('Tabnak',       'tabnak.ir',       (SELECT id FROM countries WHERE iso2 = 'IR'), 'fa', 'RSS', TRUE),
    ('KhabarOnline', 'khabaronline.ir', (SELECT id FROM countries WHERE iso2 = 'IR'), 'fa', 'RSS', TRUE)
ON CONFLICT (domain) DO UPDATE
    SET name            = EXCLUDED.name,
        home_country_id = EXCLUDED.home_country_id,
        language_code   = EXCLUDED.language_code,
        is_active       = EXCLUDED.is_active;
