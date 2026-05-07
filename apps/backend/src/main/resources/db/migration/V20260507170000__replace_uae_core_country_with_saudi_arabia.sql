/* =========================================================
   Replace incorrect UAE core country with Saudi Arabia

   The Arabic news source is Saudi Arabia (SA, SAU), not UAE (AE, ARE).
   Keep existing issue/article references when the old UAE row already
   exists in deployed databases.
   ========================================================= */

DO $$
DECLARE
    saudi_id BIGINT;
    uae_id BIGINT;
BEGIN
    SELECT id
    INTO saudi_id
    FROM countries
    WHERE iso3 = 'SAU'
       OR iso2 = 'SA'
    ORDER BY CASE WHEN iso3 = 'SAU' THEN 0 ELSE 1 END, id
    LIMIT 1;

    SELECT id
    INTO uae_id
    FROM countries
    WHERE iso3 = 'ARE'
       OR iso2 = 'AE'
       OR name_ko = '아랍에미리트'
       OR name_en = 'United Arab Emirates'
    ORDER BY id
    LIMIT 1;

    IF saudi_id IS NULL AND uae_id IS NOT NULL THEN
        UPDATE countries
        SET
            iso2 = 'SA',
            iso3 = 'SAU',
            name_ko = '사우디아라비아',
            name_en = 'Saudi Arabia',
            region_name = 'Middle East',
            is_active = TRUE
        WHERE id = uae_id;

        saudi_id := uae_id;
    ELSIF saudi_id IS NULL THEN
        INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
        VALUES ('SA', 'SAU', '사우디아라비아', 'Saudi Arabia', 'Middle East', TRUE)
        RETURNING id INTO saudi_id;
    ELSE
        UPDATE countries
        SET
            iso2 = 'SA',
            iso3 = 'SAU',
            name_ko = '사우디아라비아',
            name_en = 'Saudi Arabia',
            region_name = 'Middle East',
            is_active = TRUE
        WHERE id = saudi_id;
    END IF;

    IF uae_id IS NOT NULL AND saudi_id IS NOT NULL AND uae_id <> saudi_id THEN
        UPDATE issues
        SET representative_country_id = saudi_id
        WHERE representative_country_id = uae_id;

        UPDATE news_sources
        SET home_country_id = saudi_id
        WHERE home_country_id = uae_id;

        INSERT INTO article_countries (article_id, country_id, role, score)
        SELECT article_id, saudi_id, role, score
        FROM article_countries
        WHERE country_id = uae_id
        ON CONFLICT (article_id, country_id, role) DO UPDATE
        SET score = GREATEST(article_countries.score, EXCLUDED.score);

        DELETE FROM article_countries
        WHERE country_id = uae_id;

        DELETE FROM countries
        WHERE id = uae_id;
    END IF;
END $$;

UPDATE issues
SET title_ko = REPLACE(title_ko, '아랍에미리트', '사우디아라비아')
WHERE title_ko LIKE '%아랍에미리트%';

UPDATE issue_summaries
SET
    summary_ko = REPLACE(summary_ko, '아랍에미리트', '사우디아라비아'),
    background_ko = REPLACE(background_ko, '아랍에미리트', '사우디아라비아')
WHERE summary_ko LIKE '%아랍에미리트%'
   OR background_ko LIKE '%아랍에미리트%';

UPDATE personalized_issue_summaries
SET content = REPLACE(content, '아랍에미리트', '사우디아라비아')
WHERE content LIKE '%아랍에미리트%';

UPDATE articles
SET translated_title_ko = REPLACE(translated_title_ko, '아랍에미리트', '사우디아라비아')
WHERE translated_title_ko LIKE '%아랍에미리트%';
