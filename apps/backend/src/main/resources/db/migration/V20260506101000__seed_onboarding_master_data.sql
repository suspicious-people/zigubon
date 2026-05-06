WITH role_rows(code, name_ko, sort_order) AS (
    VALUES
        ('ROLE_TECH_ENGINEERING', '기술 / 개발 / 엔지니어링', 1),
        ('ROLE_STRATEGY_BD', '기획 / 전략 / 사업개발', 2),
        ('ROLE_MARKETING_SALES_BRANDING', '마케팅 / 세일즈 / 브랜딩', 3),
        ('ROLE_DESIGN_CREATIVE_CONTENT', '디자인 / 창작 / 콘텐츠 제작', 4),
        ('ROLE_OPERATIONS_ADMIN', '운영 / 관리 / 사무', 5),
        ('ROLE_FINANCE_ACCOUNTING_DATA', '재무 / 회계 / 데이터 분석', 6),
        ('ROLE_INVESTMENT_ASSET_MANAGEMENT', '투자 / 자산관리', 7),
        ('ROLE_RESEARCH_LEARNING_EXAM', '연구 / 학습 / 시험 준비', 8),
        ('ROLE_PRODUCTION_FIELD_TECH', '생산 / 현장 / 기술직', 9),
        ('ROLE_BUSINESS_STORE_OPERATION', '사업 운영 / 매장 운영', 10),
        ('ROLE_JOB_CAREER_SEARCH', '구직 / 진로 탐색', 11),
        ('ROLE_NONE', '특정 활동 없음', 12),
        ('ROLE_OTHER', '기타', 13)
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

WITH industry_parent_rows(code, name_ko, sort_order) AS (
    VALUES
        ('INDUSTRY_IT_PLATFORM_SOFTWARE', 'IT / 플랫폼 / 소프트웨어', 1),
        ('INDUSTRY_SEMICONDUCTOR_ELECTRONICS', '반도체 / 전자', 2),
        ('INDUSTRY_MANUFACTURING_INDUSTRIALS', '제조 / 산업재', 3),
        ('INDUSTRY_FINANCE_INVESTMENT', '금융 / 투자', 4),
        ('INDUSTRY_ENERGY_CHEMICAL', '에너지 / 화학', 5),
        ('INDUSTRY_BIO_HEALTHCARE', '바이오 / 헬스케어', 6),
        ('INDUSTRY_COMMERCE_RETAIL', '유통 / 커머스', 7),
        ('INDUSTRY_LOGISTICS_TRANSPORT', '물류 / 운송', 8),
        ('INDUSTRY_REAL_ESTATE_CONSTRUCTION', '건설 / 부동산', 9),
        ('INDUSTRY_MEDIA_ENTERTAINMENT', '콘텐츠 / 미디어 / 엔터', 10),
        ('INDUSTRY_CONSUMER_FNB', '소비재 / 식음료', 11),
        ('INDUSTRY_PUBLIC_EDU_RESEARCH', '공공 / 교육 / 연구', 12),
        ('INDUSTRY_OTHER', '기타', 13)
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
    'INDUSTRY',
    name_ko,
    1,
    sort_order,
    TRUE
FROM industry_parent_rows
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category_type = EXCLUDED.category_type,
    name_ko = EXCLUDED.name_ko,
    depth = EXCLUDED.depth,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

WITH industry_child_rows(parent_code, code, name_ko, sort_order) AS (
    VALUES
        ('INDUSTRY_IT_PLATFORM_SOFTWARE', 'INDUSTRY_BACKEND_INFRA', '백엔드 / 인프라', 1),
        ('INDUSTRY_IT_PLATFORM_SOFTWARE', 'INDUSTRY_FRONTEND_APP', '프론트엔드 / 앱', 2),
        ('INDUSTRY_IT_PLATFORM_SOFTWARE', 'INDUSTRY_DATA_ML_AI', '데이터 / 머신러닝 / AI', 3),
        ('INDUSTRY_IT_PLATFORM_SOFTWARE', 'INDUSTRY_SAAS_PLATFORM', 'SaaS / 플랫폼', 4),
        ('INDUSTRY_IT_PLATFORM_SOFTWARE', 'INDUSTRY_SECURITY', '보안', 5),
        ('INDUSTRY_SEMICONDUCTOR_ELECTRONICS', 'INDUSTRY_FABLESS', '반도체 설계', 1),
        ('INDUSTRY_SEMICONDUCTOR_ELECTRONICS', 'INDUSTRY_FOUNDRY', '파운드리', 2),
        ('INDUSTRY_SEMICONDUCTOR_ELECTRONICS', 'INDUSTRY_CHIP_EQUIPMENT_MATERIALS', '장비 / 소부장', 3),
        ('INDUSTRY_SEMICONDUCTOR_ELECTRONICS', 'INDUSTRY_DISPLAY', '디스플레이', 4),
        ('INDUSTRY_SEMICONDUCTOR_ELECTRONICS', 'INDUSTRY_CONSUMER_ELECTRONICS', '소비자 전자제품', 5),
        ('INDUSTRY_MANUFACTURING_INDUSTRIALS', 'INDUSTRY_MACHINERY_HEAVY', '기계 / 중공업', 1),
        ('INDUSTRY_MANUFACTURING_INDUSTRIALS', 'INDUSTRY_AUTO_PARTS', '자동차 부품', 2),
        ('INDUSTRY_MANUFACTURING_INDUSTRIALS', 'INDUSTRY_SMART_FACTORY', '스마트팩토리 / 자동화', 3),
        ('INDUSTRY_MANUFACTURING_INDUSTRIALS', 'INDUSTRY_INDUSTRIAL_MATERIALS', '산업용 소재', 4),
        ('INDUSTRY_FINANCE_INVESTMENT', 'INDUSTRY_BANKING', '은행', 1),
        ('INDUSTRY_FINANCE_INVESTMENT', 'INDUSTRY_SECURITIES_TRADING', '증권 / 트레이딩', 2),
        ('INDUSTRY_FINANCE_INVESTMENT', 'INDUSTRY_ASSET_MANAGEMENT_FUND', '자산운용 / 펀드', 3),
        ('INDUSTRY_FINANCE_INVESTMENT', 'INDUSTRY_INSURANCE', '보험', 4),
        ('INDUSTRY_FINANCE_INVESTMENT', 'INDUSTRY_FINTECH', '핀테크', 5),
        ('INDUSTRY_ENERGY_CHEMICAL', 'INDUSTRY_OIL_GAS', '석유 / 가스', 1),
        ('INDUSTRY_ENERGY_CHEMICAL', 'INDUSTRY_REFINING', '정유', 2),
        ('INDUSTRY_ENERGY_CHEMICAL', 'INDUSTRY_CHEMICAL_MATERIALS', '화학 소재', 3),
        ('INDUSTRY_ENERGY_CHEMICAL', 'INDUSTRY_POWER_UTILITIES', '전력 / 유틸리티', 4),
        ('INDUSTRY_BIO_HEALTHCARE', 'INDUSTRY_PHARMA', '제약', 1),
        ('INDUSTRY_BIO_HEALTHCARE', 'INDUSTRY_BIOTECH', '바이오 기술', 2),
        ('INDUSTRY_BIO_HEALTHCARE', 'INDUSTRY_MEDICAL_DEVICE', '의료기기', 3),
        ('INDUSTRY_BIO_HEALTHCARE', 'INDUSTRY_HEALTHCARE_SERVICE', '헬스케어 서비스', 4),
        ('INDUSTRY_COMMERCE_RETAIL', 'INDUSTRY_ECOMMERCE', '이커머스', 1),
        ('INDUSTRY_COMMERCE_RETAIL', 'INDUSTRY_OFFLINE_RETAIL', '리테일 / 오프라인', 2),
        ('INDUSTRY_COMMERCE_RETAIL', 'INDUSTRY_DISTRIBUTION_LOGISTICS', '물류 연계 유통', 3),
        ('INDUSTRY_LOGISTICS_TRANSPORT', 'INDUSTRY_SHIPPING', '해운', 1),
        ('INDUSTRY_LOGISTICS_TRANSPORT', 'INDUSTRY_AIRLINE', '항공', 2),
        ('INDUSTRY_LOGISTICS_TRANSPORT', 'INDUSTRY_LAST_MILE', '택배 / 라스트마일', 3),
        ('INDUSTRY_LOGISTICS_TRANSPORT', 'INDUSTRY_SUPPLY_CHAIN', '공급망 관리', 4),
        ('INDUSTRY_REAL_ESTATE_CONSTRUCTION', 'INDUSTRY_RESIDENTIAL_REAL_ESTATE', '주거용 부동산', 1),
        ('INDUSTRY_REAL_ESTATE_CONSTRUCTION', 'INDUSTRY_COMMERCIAL_REAL_ESTATE', '상업용 부동산', 2),
        ('INDUSTRY_REAL_ESTATE_CONSTRUCTION', 'INDUSTRY_CONSTRUCTION_INFRA', '건설 / 인프라', 3),
        ('INDUSTRY_MEDIA_ENTERTAINMENT', 'INDUSTRY_BROADCAST_OTT', '방송 / OTT', 1),
        ('INDUSTRY_MEDIA_ENTERTAINMENT', 'INDUSTRY_GAME', '게임', 2),
        ('INDUSTRY_MEDIA_ENTERTAINMENT', 'INDUSTRY_MUSIC_FILM', '음악 / 영화', 3),
        ('INDUSTRY_MEDIA_ENTERTAINMENT', 'INDUSTRY_AD_MEDIA', '광고 / 미디어', 4),
        ('INDUSTRY_CONSUMER_FNB', 'INDUSTRY_FOOD_BEVERAGE', '식품 / 음료', 1),
        ('INDUSTRY_CONSUMER_FNB', 'INDUSTRY_FASHION_BEAUTY', '패션 / 뷰티', 2),
        ('INDUSTRY_CONSUMER_FNB', 'INDUSTRY_HOUSEHOLD_GOODS', '생활용품', 3),
        ('INDUSTRY_PUBLIC_EDU_RESEARCH', 'INDUSTRY_PUBLIC_AGENCY', '공공기관', 1),
        ('INDUSTRY_PUBLIC_EDU_RESEARCH', 'INDUSTRY_EDUCATION', '교육 / 학원', 2),
        ('INDUSTRY_PUBLIC_EDU_RESEARCH', 'INDUSTRY_RESEARCH_INSTITUTE', '연구기관', 3),
        ('INDUSTRY_OTHER', 'INDUSTRY_AGRICULTURE_FOOD', '농업 / 식량', 1),
        ('INDUSTRY_OTHER', 'INDUSTRY_NONE', '특정 산업 없음', 2),
        ('INDUSTRY_OTHER', 'INDUSTRY_ETC', '기타', 3)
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
    child.code,
    parent.id,
    'INDUSTRY',
    child.name_ko,
    2,
    child.sort_order,
    TRUE
FROM industry_child_rows child
JOIN job_categories parent ON parent.code = child.parent_code
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category_type = EXCLUDED.category_type,
    name_ko = EXCLUDED.name_ko,
    depth = EXCLUDED.depth,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

WITH topic_parent_rows(code, category, name_ko, sort_order) AS (
    VALUES
        ('INTEREST_TECH_INNOVATION', 'INTEREST', '혁신 기술 & 빅테크', 1),
        ('INTEREST_MACRO_MARKETS', 'INTEREST', '거시 경제 & 자산 시장', 2),
        ('INTEREST_GEOPOLITICS', 'INTEREST', '지정학 & 글로벌 정세', 3),
        ('INTEREST_SUSTAINABILITY_HUMANITY', 'INTEREST', '지속가능성 & 인류', 4),
        ('INTEREST_CULTURE_LIFESTYLE', 'INTEREST', '컬처 & 라이프스타일', 5),
        ('ASSET_DOMESTIC_STOCK', 'ASSET', '국내 주식', 1),
        ('ASSET_US_GLOBAL_STOCK', 'ASSET', '해외 주식', 2),
        ('ASSET_CRYPTO', 'ASSET', '가상자산', 3),
        ('ASSET_COMMODITY_FX', 'ASSET', '원자재 / 환율', 4),
        ('ASSET_SAFE', 'ASSET', '안전 자산', 5),
        ('ASSET_REAL_ESTATE', 'ASSET', '부동산', 6)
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
    category,
    name_ko,
    sort_order,
    TRUE
FROM topic_parent_rows
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category = EXCLUDED.category,
    name_ko = EXCLUDED.name_ko,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

WITH topic_child_rows(parent_code, code, category, name_ko, sort_order) AS (
    VALUES
        ('INTEREST_TECH_INNOVATION', 'INTEREST_GENERATIVE_AI_REGULATION', 'INTEREST', '생성형 AI & 글로벌 규제', 1),
        ('INTEREST_TECH_INNOVATION', 'INTEREST_SEMICONDUCTOR_SUPREMACY', 'INTEREST', '글로벌 반도체 패권 경쟁', 2),
        ('INTEREST_TECH_INNOVATION', 'INTEREST_WEB3_CRYPTO_ECOSYSTEM', 'INTEREST', 'Web3 & 가상자산 생태계', 3),
        ('INTEREST_TECH_INNOVATION', 'INTEREST_US_BIG_TECH_REGULATION', 'INTEREST', '미국 빅테크 실적 & 독점 규제', 4),
        ('INTEREST_MACRO_MARKETS', 'INTEREST_FED_GLOBAL_RATES', 'INTEREST', '미국 연준 & 글로벌 금리', 1),
        ('INTEREST_MACRO_MARKETS', 'INTEREST_FX_VOLATILITY', 'INTEREST', '환율 변동성 & 외환 시장', 2),
        ('INTEREST_MACRO_MARKETS', 'INTEREST_COMMODITY_FOOD_PRICES', 'INTEREST', '국제 원자재 & 식량 가격', 3),
        ('INTEREST_MACRO_MARKETS', 'INTEREST_GLOBAL_REITS_INFRA', 'INTEREST', '글로벌 부동산 & 인프라 리츠', 4),
        ('INTEREST_MACRO_MARKETS', 'INTEREST_BITCOIN_CRYPTO_MARKET', 'INTEREST', '비트코인 & 가상자산 동향', 5),
        ('INTEREST_GEOPOLITICS', 'INTEREST_US_CHINA_TRADE_TARIFFS', 'INTEREST', '미·중 무역 갈등 & 관세 정책', 1),
        ('INTEREST_GEOPOLITICS', 'INTEREST_MIDEAST_EUROPE_RISK', 'INTEREST', '중동·유럽 지정학 리스크', 2),
        ('INTEREST_GEOPOLITICS', 'INTEREST_TRADE_RESHORING_SUPPLY', 'INTEREST', '글로벌 무역 재편 & 생산 기지 이동', 3),
        ('INTEREST_GEOPOLITICS', 'INTEREST_RESOURCE_WEAPONIZATION_FOOD_SECURITY', 'INTEREST', '국가 자원 무기화 & 식량 안보', 4),
        ('INTEREST_SUSTAINABILITY_HUMANITY', 'INTEREST_CLIMATE_EXTREME_WEATHER', 'INTEREST', '기후 위기 & 기상 이변 타격', 1),
        ('INTEREST_SUSTAINABILITY_HUMANITY', 'INTEREST_CLEAN_ENERGY_BATTERY', 'INTEREST', '친환경 에너지 & 2차 전지', 2),
        ('INTEREST_SUSTAINABILITY_HUMANITY', 'INTEREST_GLOBAL_HEALTHCARE_AGING', 'INTEREST', '글로벌 헬스케어 & 고령화', 3),
        ('INTEREST_SUSTAINABILITY_HUMANITY', 'INTEREST_SPACE_AEROSPACE_MOBILITY', 'INTEREST', '우주 항공 & 미래 모빌리티', 4),
        ('INTEREST_CULTURE_LIFESTYLE', 'INTEREST_K_CONTENT_ENTERTAINMENT', 'INTEREST', 'K-콘텐츠 & 엔터 글로벌 진출', 1),
        ('INTEREST_CULTURE_LIFESTYLE', 'INTEREST_LUXURY_CONSUMER_TRENDS', 'INTEREST', '글로벌 럭셔리 & 소비재 트렌드', 2),
        ('INTEREST_CULTURE_LIFESTYLE', 'INTEREST_TOURISM_AIRLINES', 'INTEREST', '글로벌 관광 & 항공업 동향', 3),
        ('INTEREST_CULTURE_LIFESTYLE', 'INTEREST_LABOR_MARKET_POLICY', 'INTEREST', '글로벌 노동 시장 & 정책 동향', 4),
        ('ASSET_DOMESTIC_STOCK', 'ASSET_DOMESTIC_LARGE_CAP', 'ASSET', '대형주', 1),
        ('ASSET_DOMESTIC_STOCK', 'ASSET_DOMESTIC_SMALL_MID_CAP', 'ASSET', '중소형주', 2),
        ('ASSET_DOMESTIC_STOCK', 'ASSET_DOMESTIC_THEME_GROWTH', 'ASSET', '테마주 / 성장주', 3),
        ('ASSET_DOMESTIC_STOCK', 'ASSET_DOMESTIC_DIVIDEND_VALUE', 'ASSET', '배당주 / 가치주', 4),
        ('ASSET_DOMESTIC_STOCK', 'ASSET_DOMESTIC_ETF', 'ASSET', 'ETF', 5),
        ('ASSET_US_GLOBAL_STOCK', 'ASSET_US_BIG_TECH', 'ASSET', '미국 빅테크', 1),
        ('ASSET_US_GLOBAL_STOCK', 'ASSET_US_GENERAL_STOCK', 'ASSET', '미국 일반주', 2),
        ('ASSET_US_GLOBAL_STOCK', 'ASSET_GLOBAL_ETF', 'ASSET', '글로벌 ETF', 3),
        ('ASSET_US_GLOBAL_STOCK', 'ASSET_EMERGING_MARKET_STOCK', 'ASSET', '신흥국 주식', 4),
        ('ASSET_US_GLOBAL_STOCK', 'ASSET_OVERSEAS_DIVIDEND', 'ASSET', '해외 배당주', 5),
        ('ASSET_CRYPTO', 'ASSET_BTC', 'ASSET', '비트코인', 1),
        ('ASSET_CRYPTO', 'ASSET_ETH', 'ASSET', '이더리움', 2),
        ('ASSET_CRYPTO', 'ASSET_ALTCOIN', 'ASSET', '알트코인', 3),
        ('ASSET_CRYPTO', 'ASSET_DEFI_WEB3', 'ASSET', '디파이 / Web3', 4),
        ('ASSET_CRYPTO', 'ASSET_NFT_METAVERSE', 'ASSET', 'NFT / 메타버스', 5),
        ('ASSET_COMMODITY_FX', 'ASSET_GOLD_SILVER', 'ASSET', '금 / 은', 1),
        ('ASSET_COMMODITY_FX', 'ASSET_OIL_ENERGY', 'ASSET', '원유 / 에너지', 2),
        ('ASSET_COMMODITY_FX', 'ASSET_AGRICULTURE_COMMODITY', 'ASSET', '농산물', 3),
        ('ASSET_COMMODITY_FX', 'ASSET_USD', 'ASSET', '달러', 4),
        ('ASSET_COMMODITY_FX', 'ASSET_JPY', 'ASSET', '엔화', 5),
        ('ASSET_COMMODITY_FX', 'ASSET_OTHER_FX', 'ASSET', '기타 외화', 6),
        ('ASSET_SAFE', 'ASSET_DEPOSIT_SAVINGS', 'ASSET', '예금 / 적금', 1),
        ('ASSET_SAFE', 'ASSET_KR_BOND', 'ASSET', '국내 국채', 2),
        ('ASSET_SAFE', 'ASSET_OVERSEAS_BOND', 'ASSET', '해외 국채', 3),
        ('ASSET_SAFE', 'ASSET_BOND_ETF', 'ASSET', '채권 ETF', 4),
        ('ASSET_REAL_ESTATE', 'ASSET_KR_APARTMENT', 'ASSET', '국내 아파트', 1),
        ('ASSET_REAL_ESTATE', 'ASSET_COMMERCIAL_REAL_ESTATE', 'ASSET', '상업용 부동산', 2),
        ('ASSET_REAL_ESTATE', 'ASSET_LAND', 'ASSET', '토지', 3),
        ('ASSET_REAL_ESTATE', 'ASSET_OVERSEAS_REAL_ESTATE', 'ASSET', '해외 부동산', 4),
        ('ASSET_REAL_ESTATE', 'ASSET_REITS', 'ASSET', '리츠', 5)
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
    child.code,
    parent.id,
    child.category,
    child.name_ko,
    child.sort_order,
    TRUE
FROM topic_child_rows child
JOIN topics parent ON parent.code = child.parent_code
ON CONFLICT (code) WHERE code IS NOT NULL DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    category = EXCLUDED.category,
    name_ko = EXCLUDED.name_ko,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;
