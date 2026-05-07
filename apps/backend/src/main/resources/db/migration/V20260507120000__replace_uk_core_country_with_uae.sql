/* =========================================================
   Replace incorrect MVP country seed row: United Kingdom -> UAE

   The existing seed used the second core country slot for GBR, while
   frontend/API flows now use ARE. Keep the existing id so already-seeded
   issue rows that reference this country continue to work.
   ========================================================= */

UPDATE countries
SET
    iso2 = 'AE',
    iso3 = 'ARE',
    name_ko = '아랍에미리트',
    name_en = 'United Arab Emirates',
    region_name = 'Middle East',
    is_active = TRUE
WHERE id = 2
  AND iso2 = 'GB'
  AND iso3 = 'GBR';

INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name, is_active)
SELECT 'AE', 'ARE', '아랍에미리트', 'United Arab Emirates', 'Middle East', TRUE
WHERE NOT EXISTS (
    SELECT 1
    FROM countries
    WHERE iso3 = 'ARE'
);
