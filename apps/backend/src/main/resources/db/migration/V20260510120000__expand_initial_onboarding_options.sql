ALTER TABLE user_profiles
    DROP CONSTRAINT IF EXISTS user_profiles_career_status_check;

ALTER TABLE user_profiles
    ADD CONSTRAINT user_profiles_career_status_check
    CHECK (
        career_status IN (
            'STUDENT',
            'JOB_SEEKER',
            'EMPLOYED',
            'FREELANCER',
            'SELF_EMPLOYED',
            'STARTUP_PREPARING',
            'STARTUP_EMPLOYEE',
            'UNEMPLOYED',
            'ON_LEAVE',
            'CAREER_TRANSITION',
            'CAREGIVING_HOMEMAKER',
            'RETIRED',
            'OTHER'
        )
    );

WITH role_rows(code, name_ko, sort_order) AS (
    VALUES
        ('ROLE_RESEARCH_LEARNING_EXAM', '연구 / 학습', 8),
        ('ROLE_PRODUCTION_FIELD_TECH', '생산 / 현장', 9),
        ('ROLE_BUSINESS_STORE_OPERATION', '사업 / 매장 운영', 10),
        ('ROLE_EDUCATION_TEACHING', '교육 / 강의', 14),
        ('ROLE_MEDICAL_HEALTHCARE', '의료 / 보건', 15),
        ('ROLE_LEGAL_COMPLIANCE', '법률 / 규제 / 컴플라이언스', 16),
        ('ROLE_PUBLIC_ADMINISTRATION', '공공 / 행정', 17),
        ('ROLE_JOURNALISM_RESEARCH', '언론 / 리서치', 18),
        ('ROLE_COUNSELING_WELFARE', '상담 / 복지', 19)
)
INSERT INTO job_categories (
    code,
    parent_id,
    category_type,
    name_ko,
    depth,
    sort_order,
    is_active
)
SELECT
    code,
    NULL,
    'ROLE',
    name_ko,
    1,
    sort_order,
    TRUE
FROM role_rows
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category_type = EXCLUDED.category_type,
    name_ko = EXCLUDED.name_ko,
    depth = EXCLUDED.depth,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

WITH initial_interest_rows(code, name_ko, sort_order) AS (
    VALUES
        ('INTEREST_TECH_AI', '기술/AI', 101),
        ('INTEREST_ECONOMY_ASSETS', '경제/자산', 102),
        ('INTEREST_REGIONS_INTERNATIONAL', '지역/국제사회', 103),
        ('INTEREST_CLIMATE_ENERGY', '기후/환경/에너지', 104),
        ('INTEREST_CULTURE_LIFESTYLE_GENERAL', '문화/라이프스타일', 105),
        ('INTEREST_SOCIETY_POLICY_REGULATION', '사회/정책/규제', 106),
        ('INTEREST_HEALTH_MEDICAL', '건강/의료', 107),
        ('INTEREST_SAFETY_DISASTER', '안전/재난', 108)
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
    'INTEREST',
    name_ko,
    sort_order,
    TRUE
FROM initial_interest_rows
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category = EXCLUDED.category,
    name_ko = EXCLUDED.name_ko,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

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
