WITH initial_asset_rows(code, name_ko, sort_order) AS (
    VALUES
        ('ASSET_DOMESTIC_STOCK', '국내 주식', 101),
        ('ASSET_GLOBAL_STOCK', '미국/해외 주식', 102),
        ('ASSET_CRYPTO', '가상자산', 103),
        ('ASSET_FX_GOLD_COMMODITY', '환율/금/원자재', 104),
        ('ASSET_BONDS_RATES_DEPOSITS', '채권/금리/예적금', 105),
        ('ASSET_REAL_ESTATE_REITS', '부동산/리츠', 106)
)
INSERT INTO topics (
    code,
    parent_id,
    category,
    name_ko,
    sort_order,
    is_active
)
SELECT
    code,
    NULL,
    'ASSET',
    name_ko,
    sort_order,
    TRUE
FROM initial_asset_rows
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category = EXCLUDED.category,
    name_ko = EXCLUDED.name_ko,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

WITH asset_replacement AS (
    SELECT
        old_asset.id AS old_topic_id,
        new_asset.id AS new_topic_id
    FROM topics old_asset
    JOIN topics new_asset ON new_asset.code = 'ASSET_GLOBAL_STOCK'
    WHERE old_asset.code = 'ASSET_US_STOCK'
)
INSERT INTO user_asset_topics (
    user_id,
    topic_id,
    created_at
)
SELECT
    user_asset_topics.user_id,
    asset_replacement.new_topic_id,
    user_asset_topics.created_at
FROM user_asset_topics
JOIN asset_replacement
    ON asset_replacement.old_topic_id = user_asset_topics.topic_id
ON CONFLICT (user_id, topic_id) DO NOTHING;

DELETE FROM user_asset_topics
WHERE topic_id = (
    SELECT id
    FROM topics
    WHERE code = 'ASSET_US_STOCK'
);

UPDATE topics
SET is_active = FALSE
WHERE code = 'ASSET_US_STOCK';
