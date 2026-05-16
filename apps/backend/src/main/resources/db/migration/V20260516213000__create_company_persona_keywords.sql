CREATE TABLE IF NOT EXISTS company_keywords (
    id BIGSERIAL PRIMARY KEY,
    category VARCHAR(40) NOT NULL CHECK (
        category IN (
            'INDUSTRY',
            'BUSINESS_MODEL',
            'CUSTOMER',
            'SENSITIVE_ISSUE',
            'RISK',
            'OPPORTUNITY'
        )
    ),
    code VARCHAR(80) NOT NULL,
    name_ko VARCHAR(120) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category, code),
    UNIQUE (category, name_ko)
);

CREATE TABLE IF NOT EXISTS persona_company_keywords (
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE,
    company_keyword_id BIGINT NOT NULL REFERENCES company_keywords(id) ON DELETE CASCADE,
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0,
    source VARCHAR(20) NOT NULL DEFAULT 'AI'
        CHECK (source IN ('AI', 'MANUAL', 'SYSTEM')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (persona_id, company_keyword_id)
);

CREATE INDEX IF NOT EXISTS idx_company_keywords_category_active
    ON company_keywords (category, is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_persona_company_keywords_keyword_id
    ON persona_company_keywords (company_keyword_id, persona_id);

INSERT INTO company_keywords (category, code, name_ko, sort_order)
VALUES
    ('INDUSTRY', 'IT_SOFTWARE', 'IT/소프트웨어', 10),
    ('INDUSTRY', 'AI_DATA', 'AI/데이터', 20),
    ('INDUSTRY', 'SECURITY', '정보보안', 30),
    ('INDUSTRY', 'EDUCATION', '교육', 40),
    ('INDUSTRY', 'FINANCE', '금융', 50),
    ('INDUSTRY', 'MANUFACTURING', '제조', 60),
    ('INDUSTRY', 'MOBILITY', '모빌리티', 70),
    ('INDUSTRY', 'COMMERCE_RETAIL', '커머스/유통', 80),
    ('INDUSTRY', 'HEALTHCARE', '헬스케어', 90),
    ('INDUSTRY', 'CONTENT_MEDIA', '콘텐츠/미디어', 100),
    ('INDUSTRY', 'CONSTRUCTION_INFRA', '건설/인프라', 110),
    ('INDUSTRY', 'ENERGY_MATERIALS', '에너지/원자재', 120),
    ('INDUSTRY', 'GENERAL_COMPANY', '일반 기업', 900),
    ('BUSINESS_MODEL', 'B2B_SERVICE', 'B2B 서비스', 10),
    ('BUSINESS_MODEL', 'B2C_SERVICE', 'B2C 서비스', 20),
    ('BUSINESS_MODEL', 'PLATFORM_OPERATION', '플랫폼 운영', 30),
    ('BUSINESS_MODEL', 'SOFTWARE_DEVELOPMENT', '소프트웨어 개발', 40),
    ('BUSINESS_MODEL', 'DATA_SERVICE', '데이터 서비스', 50),
    ('BUSINESS_MODEL', 'EDUCATION_SERVICE', '교육 서비스', 60),
    ('BUSINESS_MODEL', 'MANUFACTURING_SUPPLY', '제조/공급', 70),
    ('BUSINESS_MODEL', 'CONSULTING_OPERATION', '컨설팅/운영 대행', 80),
    ('BUSINESS_MODEL', 'COMMERCE_SALES', '커머스/판매', 90),
    ('CUSTOMER', 'ENTERPRISE_CUSTOMER', '기업 고객', 10),
    ('CUSTOMER', 'GENERAL_CONSUMER', '일반 소비자', 20),
    ('CUSTOMER', 'DEVELOPER_IT_WORKER', '개발자/IT 인력', 30),
    ('CUSTOMER', 'STUDENT_EDUCATION', '학생/교육기관', 40),
    ('CUSTOMER', 'PUBLIC_SECTOR', '공공기관', 50),
    ('CUSTOMER', 'FINANCIAL_INSTITUTION', '금융기관', 60),
    ('CUSTOMER', 'ADVERTISER', '광고주', 70),
    ('CUSTOMER', 'INVESTOR_SHAREHOLDER', '투자자/주주', 80),
    ('SENSITIVE_ISSUE', 'PRIVACY', '개인정보 보호', 10),
    ('SENSITIVE_ISSUE', 'SECURITY_INCIDENT', '정보보안', 20),
    ('SENSITIVE_ISSUE', 'COPYRIGHT_CONTENT_RIGHTS', '저작권/콘텐츠 권리', 30),
    ('SENSITIVE_ISSUE', 'REGULATORY_COMPLIANCE', '규제 준수', 40),
    ('SENSITIVE_ISSUE', 'HIRING_FAIRNESS', '채용 공정성', 50),
    ('SENSITIVE_ISSUE', 'AI_COMPETITION', 'AI 경쟁', 60),
    ('RISK', 'MARKET_COMPETITION', '시장 경쟁 심화', 10),
    ('RISK', 'TECH_CHANGE', '기술 변화 리스크', 20),
    ('RISK', 'SECURITY_ACCIDENT', '보안 사고 리스크', 30),
    ('RISK', 'REGULATORY_COMPLIANCE_RISK', '규제/컴플라이언스 리스크', 40),
    ('RISK', 'TALENT_ACQUISITION', '인재 확보 리스크', 50),
    ('RISK', 'SUPPLY_CHAIN', '공급망 리스크', 60),
    ('RISK', 'FX_RAW_MATERIAL', '환율/원자재 리스크', 70),
    ('OPPORTUNITY', 'NEW_SERVICE_EXPANSION', '신규 서비스 확대', 10),
    ('OPPORTUNITY', 'AI_AUTOMATION', 'AI/자동화 활용', 20),
    ('OPPORTUNITY', 'DATA_DRIVEN_GROWTH', '데이터 기반 성장', 30),
    ('OPPORTUNITY', 'PARTNERSHIP_EXPANSION', '파트너십 확대', 40),
    ('OPPORTUNITY', 'GLOBAL_EXPANSION', '글로벌 진출', 50),
    ('OPPORTUNITY', 'COST_EFFICIENCY', '비용 효율화', 60)
ON CONFLICT (category, code) DO UPDATE
SET name_ko = EXCLUDED.name_ko,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE,
    updated_at = NOW();
