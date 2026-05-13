/* =========================================================
   Seed canonical news sources used by news collection
   ========================================================= */

UPDATE news_sources
SET name = 'GNews'
WHERE domain = 'gnews.io'
  AND name = 'GNews (Saudi Arabia)';

INSERT INTO news_sources (name, domain, home_country_id, language_code, ingest_type, is_active)
VALUES
    ('Associated Press', 'apnews.com', NULL, 'en', 'MANUAL', TRUE),
    ('WSAU', 'wsau.com', NULL, 'en', 'MANUAL', TRUE),
    ('ING Think', 'think.ing.com', NULL, 'en', 'MANUAL', TRUE),
    ('Korea JoongAng Daily', 'koreajoongangdaily.joins.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('AJU Press', 'ajupress.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('Tom''s Hardware', 'tomshardware.com', NULL, 'en', 'MANUAL', TRUE),
    ('PC Gamer', 'pcgamer.com', NULL, 'en', 'MANUAL', TRUE),
    ('Yonhap News Agency', 'en.yna.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('Seoul Economic Daily', 'en.sedaily.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('Le Monde', 'lemonde.fr', NULL, 'en', 'MANUAL', TRUE),
    ('Korea.net', 'korea.net', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('증권플러스 뉴스룸', 'newsroom.stockplus.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('한겨레', 'hani.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('아시아경제', 'asiae.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('한국경제', 'hankyung.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('파이낸셜뉴스', 'fnnews.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('SBS 뉴스', 'news.sbs.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('서울신문', 'seoul.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('머니투데이', 'mt.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('스포츠경향', 'sports.khan.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'ko', 'MANUAL', TRUE),
    ('네이버 뉴스', 'news.naver.com', NULL, 'ko', 'CRAWLING', TRUE),
    ('CNN', 'edition.cnn.com', NULL, 'en', 'CRAWLING', TRUE),
    ('야후 재팬 뉴스', 'news.yahoo.co.jp', NULL, 'ja', 'CRAWLING', TRUE),
    ('GNews', 'gnews.io', NULL, 'ar', 'API', TRUE)
ON CONFLICT (domain) DO UPDATE
SET
    name = EXCLUDED.name,
    home_country_id = EXCLUDED.home_country_id,
    language_code = EXCLUDED.language_code,
    ingest_type = EXCLUDED.ingest_type,
    is_active = EXCLUDED.is_active;
