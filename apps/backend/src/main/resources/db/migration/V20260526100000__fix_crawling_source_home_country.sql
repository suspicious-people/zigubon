UPDATE news_sources
SET home_country_id = (SELECT id FROM countries WHERE iso2 = 'US')
WHERE domain = 'edition.cnn.com';

UPDATE news_sources
SET home_country_id = (SELECT id FROM countries WHERE iso2 = 'JP')
WHERE domain = 'news.yahoo.co.jp';

UPDATE news_sources
SET home_country_id = (SELECT id FROM countries WHERE iso2 = 'KR')
WHERE domain = 'news.naver.com';
