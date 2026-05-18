-- PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid() 함수 사용을 위한 확장
CREATE EXTENSION IF NOT EXISTS vector;   -- pgvector 기반 임베딩 컬럼/벡터 인덱스 사용을 위한 확장

/* =========================================================
   1. Users / profile / topics
   ========================================================= */

CREATE TABLE users ( -- 서비스 사용자 기본 계정 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 사용자 PK
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE', 'DELETED')), -- 계정 상태: 활성/비활성/삭제
    user_role VARCHAR(20) NOT NULL DEFAULT 'USER'
        CHECK (user_role IN ('USER', 'ADMIN')), -- 사용자 권한: 일반 사용자/관리자
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 계정 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 계정 정보 마지막 수정 시각
);

CREATE TABLE user_social_accounts ( -- 사용자와 소셜 로그인 계정을 연결하는 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 소셜 계정 연결 PK
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- 연결된 사용자, 사용자 삭제 시 함께 삭제
    provider VARCHAR(20) NOT NULL CHECK (provider IN ('GOOGLE', 'KAKAO', 'NAVER')), -- 소셜 로그인 제공자
    provider_user_id VARCHAR(255) NOT NULL, -- 제공자 측 사용자 고유 식별자
    provider_email VARCHAR(255), -- 제공자 측 이메일, 동의 범위에 따라 NULL 가능
    provider_nickname VARCHAR(255), -- 제공자 측 닉네임, 동의 범위에 따라 NULL 가능
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 소셜 계정 연결 생성 시각
    UNIQUE (provider, provider_user_id) -- 동일 제공자 내 같은 계정의 중복 연결 방지
);

CREATE TABLE job_categories ( -- 직업/역할 및 산업군 분류 마스터 테이블
    id BIGSERIAL PRIMARY KEY, -- 직업/산업군 카테고리 PK
    code VARCHAR(100), -- 프론트/시드/백엔드 매핑용 안정 식별자, 예: ROLE_TECH_ENGINEERING
    parent_id BIGINT REFERENCES job_categories(id) ON DELETE SET NULL, -- 상위 카테고리, 대분류-소분류 계층 표현용
    category_type VARCHAR(20) NOT NULL CHECK (category_type IN ('ROLE', 'INDUSTRY')), -- ROLE=직무/역할, INDUSTRY=산업군
    name_ko VARCHAR(100) NOT NULL, -- 한글 카테고리명
    name_en VARCHAR(100), -- 영문 카테고리명
    depth INT NOT NULL DEFAULT 1, -- 계층 깊이, 예: 1=대분류, 2=소분류
    sort_order INT NOT NULL DEFAULT 0, -- 화면 노출 순서
    is_active BOOLEAN NOT NULL DEFAULT TRUE -- 서비스에서 사용/노출 여부
);

CREATE TABLE countries ( -- 국가 마스터 테이블
    id BIGSERIAL PRIMARY KEY, -- 국가 PK
    iso2 VARCHAR(2) NOT NULL UNIQUE, -- ISO 3166-1 alpha-2 국가 코드, 예: KR, US
    iso3 VARCHAR(3) NOT NULL UNIQUE, -- ISO 3166-1 alpha-3 국가 코드, 예: KOR, USA
    name_ko VARCHAR(100) NOT NULL, -- 국가 한글명
    name_en VARCHAR(100) NOT NULL, -- 국가 영문명
    region_name VARCHAR(100), -- 지역권 이름, 예: 동아시아, 북미, 중동
    is_active BOOLEAN NOT NULL DEFAULT TRUE -- 서비스에서 표시/사용 여부
);

CREATE TABLE country_aliases ( -- 국가명/수도/약칭 등 국가 판별용 별칭 테이블
    id BIGSERIAL PRIMARY KEY, -- 국가 별칭 PK
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE, -- 별칭이 가리키는 국가
    alias VARCHAR(150) NOT NULL, -- 원본 별칭 문자열
    normalized_alias VARCHAR(150) NOT NULL, -- 검색/비교용 정규화 별칭
    language_code VARCHAR(10) NOT NULL DEFAULT 'und', -- 별칭 언어 코드, 알 수 없으면 und
    alias_type VARCHAR(30) NOT NULL DEFAULT 'COMMON'
        CHECK (alias_type IN ('OFFICIAL', 'COMMON', 'ABBREVIATION', 'DEMONYM', 'CAPITAL', 'ALTERNATIVE')), -- 별칭 유형
    weight NUMERIC(5, 4) NOT NULL DEFAULT 1.0
        CHECK (weight >= 0 AND weight <= 1), -- 국가 매칭 신뢰도/가중치
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 별칭 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 별칭 마지막 수정 시각
    UNIQUE (country_id, normalized_alias, language_code, alias_type) -- 국가별 동일 정규화 별칭 중복 방지
);

CREATE TABLE user_profiles ( -- 사용자 1:1 프로필 테이블
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, -- 사용자 PK이자 FK, 사용자 삭제 시 프로필도 삭제
    age_group VARCHAR(20) CHECK (age_group IN ('TEENS', '20S', '30S', '40S', '50S', '60S_PLUS')), -- 사용자 연령대, 현재 온보딩에서는 미사용
    explanation_level VARCHAR(20) NOT NULL DEFAULT 'GENERAL'
        CHECK (explanation_level IN ('EASY', 'GENERAL')), -- 개인화 설명 난이도: EASY=쉽게 풀어서, GENERAL=핵심 중심
    career_status VARCHAR(30) NOT NULL CHECK (
        career_status IN (
            'STUDENT', -- 학생
            'JOB_SEEKER', -- 취업준비생
            'EMPLOYED', -- 직장인
            'FREELANCER', -- 프리랜서
            'SELF_EMPLOYED', -- 자영업자
            'STARTUP_PREPARING', -- 창업 준비 중
            'STARTUP_EMPLOYEE', -- 스타트업 종사자
            'UNEMPLOYED', -- 무직
            'ON_LEAVE', -- 휴직
            'CAREER_TRANSITION', -- 이직/커리어 전환 준비 중
            'CAREGIVING_HOMEMAKER', -- 돌봄/가사 중심 상태
            'RETIRED', -- 은퇴
            'OTHER' -- 기타
        )
    ), -- 현재 커리어 상태
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 프로필 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 프로필 마지막 수정 시각
);

CREATE TABLE user_job_categories ( -- 사용자가 선택한 직업/산업군 매핑 테이블
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- 직업/산업군을 선택한 사용자
    job_category_id BIGINT NOT NULL REFERENCES job_categories(id) ON DELETE CASCADE, -- 선택된 직업/산업군 카테고리
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 선택/등록 시각
    PRIMARY KEY (user_id, job_category_id) -- 사용자별 동일 직업/산업군 중복 선택 방지
);

CREATE TABLE topics ( -- 관심사/자산/이슈 토픽 마스터 테이블
    id BIGSERIAL PRIMARY KEY, -- 토픽 PK
    code VARCHAR(100), -- 프론트/시드/백엔드 매핑용 안정 식별자, 예: INTEREST_GENERATIVE_AI_REGULATION
    parent_id BIGINT REFERENCES topics(id) ON DELETE SET NULL, -- 상위 토픽, 계층형 토픽 구성용
    category VARCHAR(30) NOT NULL CHECK (category IN ('INTEREST', 'ASSET', 'ISSUE')), -- 토픽 분류: 관심사/자산/이슈
    name_ko VARCHAR(100) NOT NULL, -- 한글 토픽명
    name_en VARCHAR(100), -- 영문 토픽명
    sort_order INT NOT NULL DEFAULT 0, -- 화면 노출 순서
    is_active BOOLEAN NOT NULL DEFAULT TRUE -- 서비스에서 사용/노출 여부
);

CREATE TABLE user_asset_topics ( -- 사용자가 보유하거나 관심 있는 자산 토픽 매핑 테이블
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- 자산 토픽을 가진 사용자
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE, -- 자산 관련 토픽
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 등록 시각
    PRIMARY KEY (user_id, topic_id) -- 사용자별 동일 자산 토픽 중복 등록 방지
);

CREATE TABLE user_interest_topics ( -- 사용자의 일반 관심 토픽 매핑 테이블
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- 관심사를 가진 사용자
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE, -- 관심 토픽
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 등록 시각
    PRIMARY KEY (user_id, topic_id) -- 사용자별 동일 관심 토픽 중복 등록 방지
);

CREATE TABLE user_onboarding_embeddings ( -- 사용자 온보딩 답변 기반 개인화 임베딩 캐시 테이블
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, -- 사용자 PK이자 FK
    embedding VECTOR(1024), -- 온보딩 프로필 텍스트 임베딩, 재생성 전에는 NULL 가능
    embedding_text TEXT NOT NULL, -- 임베딩 생성에 사용한 정규화 텍스트
    embedding_hash CHAR(64) NOT NULL, -- 임베딩 입력 변경 감지용 해시
    embedding_version VARCHAR(50) NOT NULL, -- 임베딩 생성 로직/프롬프트 버전
    embedding_model VARCHAR(100) NOT NULL, -- 임베딩 모델명
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 임베딩 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 임베딩 마지막 갱신 시각
);

CREATE TABLE user_personas ( -- 사용자별 개인/회사 관점 페르소나 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 페르소나 PK
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- 페르소나 소유 사용자
    name VARCHAR(80) NOT NULL, -- 페르소나 이름
    perspective_type VARCHAR(20) NOT NULL
        CHECK (perspective_type IN ('PERSON', 'COMPANY')), -- 페르소나 유형: 개인/회사
    explanation_level VARCHAR(20) NOT NULL DEFAULT 'GENERAL'
        CHECK (explanation_level IN ('EASY', 'GENERAL')), -- 설명 난이도
    is_default BOOLEAN NOT NULL DEFAULT FALSE, -- 사용자 기본 페르소나 여부
    is_active BOOLEAN NOT NULL DEFAULT TRUE, -- 사용 가능 여부
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 페르소나 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 페르소나 마지막 수정 시각
    UNIQUE (user_id, name) -- 사용자별 같은 이름 페르소나 중복 방지
);

CREATE TABLE person_persona_profiles ( -- 개인 관점 페르소나 상세 프로필 테이블
    persona_id UUID PRIMARY KEY REFERENCES user_personas(id) ON DELETE CASCADE, -- 페르소나 PK이자 FK
    age_group VARCHAR(20)
        CHECK (age_group IN ('TEENS', '20S', '30S', '40S', '50S', '60S_PLUS')), -- 연령대
    career_status VARCHAR(30) NOT NULL CHECK (
        career_status IN (
            'STUDENT', -- 학생
            'JOB_SEEKER', -- 취업준비생
            'EMPLOYED', -- 직장인
            'FREELANCER', -- 프리랜서
            'SELF_EMPLOYED', -- 자영업자
            'STARTUP_PREPARING', -- 창업 준비 중
            'STARTUP_EMPLOYEE', -- 스타트업 종사자
            'UNEMPLOYED', -- 무직
            'ON_LEAVE', -- 휴직
            'CAREER_TRANSITION', -- 이직/커리어 전환 준비 중
            'CAREGIVING_HOMEMAKER', -- 돌봄/가사 중심 상태
            'RETIRED', -- 은퇴
            'OTHER' -- 기타
        )
    ), -- 현재 커리어 상태
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 개인 프로필 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 개인 프로필 마지막 수정 시각
);

CREATE TABLE company_persona_profiles ( -- 회사 관점 페르소나 상세 프로필 테이블
    persona_id UUID PRIMARY KEY REFERENCES user_personas(id) ON DELETE CASCADE, -- 페르소나 PK이자 FK
    company_context TEXT NOT NULL, -- 사용자가 입력한 회사/서비스 맥락
    context_hash CHAR(64) NOT NULL, -- 회사 맥락 변경 감지용 해시
    extracted_keywords TEXT[], -- AI가 추출한 키워드 문자열 목록
    extracted_context JSONB, -- AI가 구조화한 회사 맥락
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 회사 프로필 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 회사 프로필 마지막 수정 시각
);

CREATE TABLE persona_job_categories ( -- 페르소나와 직업/산업군 카테고리 매핑 테이블
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE, -- 연결 페르소나
    job_category_id BIGINT NOT NULL REFERENCES job_categories(id) ON DELETE CASCADE, -- 연결 직업/산업군 카테고리
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0, -- 페르소나 내 카테고리 가중치
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 생성 시각
    PRIMARY KEY (persona_id, job_category_id) -- 페르소나별 동일 카테고리 중복 방지
);

CREATE TABLE persona_asset_topics ( -- 페르소나와 자산 토픽 매핑 테이블
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE, -- 연결 페르소나
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE, -- 연결 자산 토픽
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0, -- 페르소나 내 토픽 가중치
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 생성 시각
    PRIMARY KEY (persona_id, topic_id) -- 페르소나별 동일 자산 토픽 중복 방지
);

CREATE TABLE persona_interest_topics ( -- 페르소나와 관심 토픽 매핑 테이블
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE, -- 연결 페르소나
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE, -- 연결 관심 토픽
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0, -- 페르소나 내 토픽 가중치
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 생성 시각
    PRIMARY KEY (persona_id, topic_id) -- 페르소나별 동일 관심 토픽 중복 방지
);

CREATE TABLE persona_embeddings ( -- 페르소나 기반 개인화 임베딩 캐시 테이블
    persona_id UUID PRIMARY KEY REFERENCES user_personas(id) ON DELETE CASCADE, -- 페르소나 PK이자 FK
    embedding VECTOR(1024), -- 페르소나 텍스트 임베딩, 재생성 전에는 NULL 가능
    embedding_text TEXT NOT NULL, -- 임베딩 생성에 사용한 정규화 텍스트
    embedding_hash CHAR(64) NOT NULL, -- 임베딩 입력 변경 감지용 해시
    embedding_version VARCHAR(50) NOT NULL, -- 임베딩 생성 로직/프롬프트 버전
    embedding_model VARCHAR(100) NOT NULL, -- 임베딩 모델명
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 임베딩 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 임베딩 마지막 갱신 시각
);

CREATE TABLE company_keywords ( -- 회사 페르소나 분석용 회사 키워드 마스터 테이블
    id BIGSERIAL PRIMARY KEY, -- 회사 키워드 PK
    category VARCHAR(40) NOT NULL CHECK (
        category IN (
            'INDUSTRY',
            'BUSINESS_MODEL',
            'CUSTOMER',
            'SENSITIVE_ISSUE',
            'RISK',
            'OPPORTUNITY'
        )
    ), -- 회사 키워드 분류
    code VARCHAR(80) NOT NULL, -- 키워드 안정 식별자
    name_ko VARCHAR(120) NOT NULL, -- 사용자에게 표시할 한글 키워드명
    sort_order INTEGER NOT NULL DEFAULT 0, -- 화면 노출 순서
    is_active BOOLEAN NOT NULL DEFAULT TRUE, -- 사용 가능 여부
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 키워드 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 키워드 마지막 수정 시각
    UNIQUE (category, code), -- 분류별 코드 중복 방지
    UNIQUE (category, name_ko) -- 분류별 한글명 중복 방지
);

CREATE TABLE persona_company_keywords ( -- 회사 페르소나와 회사 키워드 매핑 테이블
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE, -- 연결 페르소나
    company_keyword_id BIGINT NOT NULL REFERENCES company_keywords(id) ON DELETE CASCADE, -- 연결 회사 키워드
    weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0, -- 페르소나 내 키워드 가중치
    source VARCHAR(20) NOT NULL DEFAULT 'AI'
        CHECK (source IN ('AI', 'MANUAL', 'SYSTEM')), -- 키워드 부여 출처
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 생성 시각
    PRIMARY KEY (persona_id, company_keyword_id) -- 페르소나별 동일 회사 키워드 중복 방지
);

/* =========================================================
   2. News sources / articles / issues
   ========================================================= */

CREATE TABLE news_sources ( -- 뉴스 출처/언론사 마스터 테이블
    id BIGSERIAL PRIMARY KEY, -- 뉴스 출처 PK
    name VARCHAR(150) NOT NULL, -- 언론사 또는 출처 이름
    domain VARCHAR(255) NOT NULL UNIQUE, -- 출처 도메인, 예: bbc.com, reuters.com
    home_country_id BIGINT REFERENCES countries(id) ON DELETE SET NULL, -- 출처 본사 또는 대표 국가
    language_code VARCHAR(10), -- 출처 기본 언어 코드, 예: ko, en, ja
    ingest_type VARCHAR(20) NOT NULL DEFAULT 'API'
        CHECK (ingest_type IN ('API', 'RSS', 'CRAWLING', 'MANUAL')), -- 기사 수집 방식
    is_active BOOLEAN NOT NULL DEFAULT TRUE, -- 현재 수집 대상 여부
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 출처 등록 시각
);

-- issues 테이블이 pipeline_run_id의 FK로 이 테이블을 참조
CREATE TABLE pipeline_runs (
    id             BIGSERIAL PRIMARY KEY,
    run_at         TIMESTAMPTZ NOT NULL UNIQUE, -- 배치 시작 정시각, 최신 마이그레이션에서 시간 단위로 정규화됨
    status         VARCHAR(20) NOT NULL DEFAULT 'RUNNING'
                   CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED')),
    total_articles INT,                          -- 이번 배치에서 수집된 전체 기사 수
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE issues ( -- 상위 이슈와 서브이슈를 함께 저장하는 계층형 이슈 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 이슈 PK
    parent_id UUID, -- 상위 이슈 PK, ROOT 이슈는 NULL
    issue_type VARCHAR(20) NOT NULL DEFAULT 'ROOT', -- 이슈 유형: ROOT=국가별 상위 이슈, SUB=세부 이슈
    title_ko VARCHAR(300) NOT NULL, -- 이슈 대표 제목
    first_detected_at TIMESTAMPTZ, -- 이슈 최초 감지 시각
    last_detected_at TIMESTAMPTZ, -- 이슈 마지막 감지 시각
    representative_country_id BIGINT REFERENCES countries(id) ON DELETE SET NULL, -- 대표 국가, 국가 필터/노출용
    hot_score NUMERIC(10, 4) NOT NULL DEFAULT 0, -- 이슈 화제성 점수
    article_count INT NOT NULL DEFAULT 0, -- 연결된 기사 수 캐시
    embedding VECTOR(1024), -- 이슈 임베딩 벡터
    pipeline_run_id BIGINT, -- 이 이슈가 생성/갱신된 뉴스 수집 파이프라인 실행
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 이슈 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 이슈 마지막 수정 시각
    CONSTRAINT fk_issues_parent_id
        FOREIGN KEY (parent_id) REFERENCES issues(id) ON DELETE CASCADE,
    CONSTRAINT fk_issues_pipeline_run_id
        FOREIGN KEY (pipeline_run_id) REFERENCES pipeline_runs(id) ON DELETE SET NULL,
    CONSTRAINT chk_issues_issue_type
        CHECK (issue_type IN ('ROOT', 'SUB')),
    CONSTRAINT chk_issues_parent_matches_type CHECK (
        (issue_type = 'ROOT' AND parent_id IS NULL)
        OR
        (issue_type = 'SUB' AND parent_id IS NOT NULL)
    ) -- 이슈 유형과 부모 이슈 관계 일관성 보장
);

CREATE TABLE issue_summaries ( -- 이슈 요약 생성 결과와 생성 상태를 저장하는 테이블
    issue_id UUID PRIMARY KEY REFERENCES issues(id) ON DELETE CASCADE, -- 요약 대상 이슈
    summary_ko TEXT, -- 이슈 요약 설명
    background_ko TEXT, -- 이슈 배경/맥락 설명
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'READY', 'FAILED')), -- 요약 생성 상태
    failure_reason VARCHAR(80), -- 요약 생성 실패 분류 코드
    failure_detail TEXT, -- 요약 생성 실패 상세 메시지
    fallback_type VARCHAR(40) NOT NULL DEFAULT 'NORMAL'
        CHECK (fallback_type IN ('NORMAL', 'EXTRACTIVE_FALLBACK', 'EMPTY_FALLBACK')), -- 요약 생성 fallback 유형
    prompt_version VARCHAR(50) NOT NULL DEFAULT 'legacy', -- 요약 생성에 사용한 프롬프트 버전, 기존 이관 데이터 기본값
    model VARCHAR(100), -- 요약 생성에 사용한 AI 모델명
    source_article_ids_hash VARCHAR(64), -- 요약 근거 기사 ID 목록의 변경 감지용 해시
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 요약 레코드 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 요약 마지막 수정 시각
);

CREATE TABLE articles ( -- 수집된 기사 원문과 처리 상태를 저장하는 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 기사 PK
    source_id BIGINT NOT NULL REFERENCES news_sources(id) ON DELETE RESTRICT, -- 기사 출처, 출처 삭제 제한
    external_id VARCHAR(255), -- 외부 API/RSS/크롤러에서 제공한 기사 식별자
    url TEXT NOT NULL, -- 기사 원문 URL
    category VARCHAR(100), -- 원문 또는 수집 시스템 기준 기사 카테고리
    original_language VARCHAR(10), -- 원문 언어 코드
    original_title TEXT NOT NULL, -- 원문 제목
    original_content TEXT, -- 원문 본문, 정책/용량상 필요 시 excerpt만 저장 가능
    translated_title_ko TEXT, -- 한국어 번역 제목
    title_translation_status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 기사 제목 번역 처리 상태
    title_translation_failure_reason VARCHAR(80), -- 기사 제목 번역 실패 분류 코드
    title_translation_failure_detail TEXT, -- 기사 제목 번역 실패 상세 메시지
    title_translation_updated_at TIMESTAMPTZ, -- 기사 제목 번역 상태 마지막 갱신 시각
    thumbnail_url TEXT, -- 기사 대표 이미지 URL
    published_at TIMESTAMPTZ, -- 기사 발행 시각
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 우리 시스템이 기사를 수집한 시각
    embedding VECTOR(1024), -- 기사 임베딩 벡터
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 기사 레코드 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 기사 레코드 마지막 수정 시각
    CONSTRAINT chk_articles_title_translation_status
        CHECK (title_translation_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'SKIPPED')), -- 기사 제목 번역 상태값 제한
    UNIQUE (url), -- 동일 URL 기사 중복 저장 방지
    UNIQUE (source_id, external_id) -- 같은 출처의 동일 외부 기사 ID 중복 저장 방지
);

CREATE TABLE issue_articles ( -- 이슈와 기사를 N:M으로 연결하는 매핑 테이블
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 연결 이슈
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE, -- 연결 기사
    cluster_score NUMERIC(10, 4) NOT NULL DEFAULT 1.0, -- 해당 이슈 중심점과의 유사도
    pipeline_run_id BIGINT REFERENCES pipeline_runs(id), -- 기사가 해당 이슈에 배정된 파이프라인 실행
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 생성 시각
    PRIMARY KEY (issue_id, article_id) -- 이슈-기사 중복 연결 방지
);

CREATE TABLE pipeline_run_top_issues ( -- 파이프라인 실행별 국가 Top 이슈 스냅샷 테이블
    id BIGSERIAL PRIMARY KEY, -- 스냅샷 PK
    pipeline_run_id BIGINT NOT NULL REFERENCES pipeline_runs(id), -- 스냅샷 대상 파이프라인 실행
    issue_id UUID NOT NULL REFERENCES issues(id), -- 스냅샷에 포함된 이슈
    country_id BIGINT NOT NULL REFERENCES countries(id), -- 국가별 Top 이슈 조회 기준 국가
    rank INT NOT NULL, -- 해당 파이프라인/국가 내 이슈 순위
    hot_score NUMERIC, -- 스냅샷 시점의 이슈 화제성 점수
    article_count INT, -- 스냅샷 시점의 기사 수
    UNIQUE (pipeline_run_id, issue_id) -- 같은 실행에서 동일 이슈 중복 스냅샷 방지
);

CREATE TABLE article_countries ( -- 기사와 관련 국가를 연결하는 매핑 테이블
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE, -- 연결 기사
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE, -- 기사와 관련된 국가
    role VARCHAR(20) NOT NULL DEFAULT 'MENTIONED'
        CHECK (role IN ('PRIMARY', 'AFFECTED', 'MENTIONED')), -- 국가 역할: 핵심/영향/단순 언급
    score NUMERIC(10, 4) NOT NULL DEFAULT 0, -- 기사와 해당 국가의 관련도 점수
    PRIMARY KEY (article_id, country_id) -- 기사-국가 조합 중복 방지
);

CREATE TABLE article_topics ( -- 기사와 토픽을 연결하는 매핑 테이블
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE, -- 연결 기사
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE, -- 연결 토픽
    score NUMERIC(10, 4) NOT NULL DEFAULT 0, -- 기사와 토픽의 관련도 점수
    PRIMARY KEY (article_id, topic_id) -- 기사-토픽 중복 연결 방지
);

CREATE TABLE issue_topics ( -- 이슈와 토픽을 연결하는 매핑 테이블
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 연결 이슈
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE, -- 연결 토픽
    score NUMERIC(10, 4) NOT NULL DEFAULT 0, -- 이슈와 토픽의 관련도 점수
    PRIMARY KEY (issue_id, topic_id) -- 이슈-토픽 중복 연결 방지
);

CREATE TABLE issue_countries ( -- 이슈와 관련 국가를 연결하는 매핑 테이블
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 연결 이슈
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE, -- 이슈와 관련된 국가
    role VARCHAR(20) NOT NULL DEFAULT 'MENTIONED'
        CHECK (role IN ('PRIMARY', 'AFFECTED', 'MENTIONED')), -- 국가 역할: 핵심/영향/단순 언급
    score NUMERIC(10, 4) NOT NULL DEFAULT 0, -- 이슈와 해당 국가의 관련도 점수
    evidence_article_count INT NOT NULL DEFAULT 0, -- 국가 관련성 판단에 사용된 기사 수
    source_count INT NOT NULL DEFAULT 0, -- 국가 관련성 판단에 사용된 출처 수
    evidence_type VARCHAR(20) NOT NULL DEFAULT 'EXPLICIT'
        CHECK (evidence_type IN ('EXPLICIT', 'INFERRED', 'MIXED')), -- 국가 관련성 근거 유형
    reason TEXT, -- 국가 관련성 판단 근거 설명
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 매핑 마지막 갱신 시각
    PRIMARY KEY (issue_id, country_id) -- 이슈-국가 중복 연결 방지
);

CREATE TABLE issue_summary_articles ( -- 이슈 요약 생성에 사용된 기사 연결 테이블
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 요약 대상 이슈
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE, -- 요약에 사용된 기사
    source_rank INT NOT NULL CHECK (source_rank > 0), -- 요약 근거 기사 노출 순서
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 연결 생성 시각
    PRIMARY KEY (issue_id, article_id), -- 같은 이슈 요약에 동일 기사 중복 연결 방지
    UNIQUE (issue_id, source_rank) -- 이슈별 근거 기사 순위 중복 방지
);

CREATE TABLE personalized_issue_summaries ( -- 사용자 온보딩 정보 기반 개인화 이슈 요약 캐시 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 개인화 요약 PK
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 개인화 요약 대상 이슈
    onboarding_hash CHAR(64) NOT NULL, -- 온보딩 응답/프로필 조합 해시
    content TEXT NOT NULL, -- 개인화된 이슈 요약 내용
    prompt_version VARCHAR(50) NOT NULL DEFAULT 'v1', -- 요약 생성에 사용한 프롬프트 버전
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 개인화 요약 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 개인화 요약 마지막 수정 시각
    CONSTRAINT ux_personalized_issue_summaries_issue_onboarding_prompt
        UNIQUE (issue_id, onboarding_hash, prompt_version) -- 같은 이슈/온보딩/프롬프트 버전 중복 방지
);

CREATE TABLE persona_issue_summaries ( -- 페르소나 기준 개인화 이슈 요약 캐시 테이블
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- 페르소나 이슈 요약 PK
    persona_id UUID NOT NULL REFERENCES user_personas(id) ON DELETE CASCADE, -- 요약 대상 페르소나
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 요약 대상 이슈
    persona_snapshot_hash CHAR(64) NOT NULL, -- 요약 생성 시점의 페르소나 스냅샷 해시
    content TEXT NOT NULL, -- 페르소나 관점으로 생성된 요약 내용
    prompt_version VARCHAR(50) NOT NULL DEFAULT 'persona_v1', -- 요약 생성 프롬프트 버전
    model VARCHAR(100), -- 요약 생성에 사용한 AI 모델명
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 요약 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 요약 마지막 수정 시각
    CONSTRAINT ux_persona_issue_summaries_persona_issue_snapshot_prompt
        UNIQUE (persona_id, issue_id, persona_snapshot_hash, prompt_version) -- 같은 페르소나/이슈/스냅샷/프롬프트 중복 방지
);

/* =========================================================
   3. Runtime cache tables
   ========================================================= */

CREATE TABLE issue_country_perspective_cache ( -- 특정 국가 관점 이슈 질의응답 캐시 테이블
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE, -- 캐시 대상 이슈
    target_country_code VARCHAR(10) NOT NULL, -- 관점 국가 코드
    target_country_name VARCHAR(100) NOT NULL, -- 관점 국가명
    answer_text TEXT NOT NULL, -- 생성된 답변 본문
    speech_text TEXT, -- 음성 출력용 답변 본문
    sources JSONB NOT NULL DEFAULT '[]'::jsonb, -- 답변 근거 소스 목록
    source VARCHAR(100) NOT NULL, -- 캐시 생성 출처/전략
    query TEXT, -- 캐시 생성에 사용한 사용자 질의
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 캐시 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 캐시 마지막 갱신 시각
    PRIMARY KEY (issue_id, target_country_code) -- 이슈와 관점 국가별 캐시 중복 방지
);

CREATE TABLE weather_location_aliases ( -- 날씨 조회용 지역명 별칭 캐시 테이블
    id BIGSERIAL PRIMARY KEY, -- 지역 별칭 캐시 PK
    alias VARCHAR(200) NOT NULL, -- 사용자가 입력한 원본 지역명/별칭
    normalized_alias VARCHAR(200) NOT NULL, -- 검색/중복 제거용 정규화 지역명
    city_name VARCHAR(200) NOT NULL, -- 매핑된 도시명
    country_name VARCHAR(200), -- 매핑된 국가명
    latitude DOUBLE PRECISION NOT NULL, -- 위도
    longitude DOUBLE PRECISION NOT NULL, -- 경도
    timezone VARCHAR(120), -- 해당 지역 타임존, 예: Asia/Seoul
    source VARCHAR(30) NOT NULL DEFAULT 'user_selection', -- 별칭 생성 출처, 예: 사용자 선택/외부 API
    hit_count INT NOT NULL DEFAULT 0, -- 해당 별칭 캐시 사용 횟수
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 캐시 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 캐시 마지막 갱신 시각
);

CREATE TABLE tts_voice_options ( -- 사용 가능한 TTS 음성 옵션 마스터 테이블
    id BIGSERIAL PRIMARY KEY, -- TTS 음성 옵션 PK
    provider VARCHAR(30) NOT NULL, -- 음성 제공자, 예: ELEVENLABS
    voice_key VARCHAR(40) NOT NULL, -- 서비스 내부 음성 식별자
    provider_voice_id VARCHAR(120) NOT NULL, -- 제공자 측 음성 식별자
    display_name_ko VARCHAR(100) NOT NULL, -- 사용자에게 표시할 한글 음성명
    description_ko VARCHAR(255), -- 음성 설명
    sort_order INT NOT NULL DEFAULT 0, -- 화면 노출 순서
    is_default BOOLEAN NOT NULL DEFAULT FALSE, -- 기본 음성 여부
    is_active BOOLEAN NOT NULL DEFAULT TRUE, -- 현재 선택 가능 여부
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 음성 옵션 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 음성 옵션 마지막 수정 시각
);

CREATE TABLE user_tts_voice_preferences ( -- 사용자별 TTS 선호 음성 설정 테이블
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, -- 사용자 PK이자 FK
    voice_option_id BIGINT NOT NULL REFERENCES tts_voice_options(id) ON DELETE RESTRICT, -- 선택한 음성 옵션
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 선호 설정 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 선호 설정 마지막 수정 시각
);

CREATE TABLE tts_audio_caches ( -- TTS 생성 결과 오디오 파일 캐시 테이블
    id BIGSERIAL PRIMARY KEY, -- TTS 캐시 PK
    cache_key CHAR(64) NOT NULL, -- 입력/모델/옵션 기반 해시 키, SHA-256 등 64자 키 가정
    input_text TEXT NOT NULL, -- 원본 TTS 입력 텍스트
    normalized_input TEXT NOT NULL, -- 캐시 키 생성을 위한 정규화 입력 텍스트
    model VARCHAR(80) NOT NULL, -- 사용한 TTS 모델명
    voice VARCHAR(40) NOT NULL, -- 사용한 음성 이름
    response_format VARCHAR(20) NOT NULL, -- 오디오 응답 포맷, 예: mp3, wav
    instructions TEXT, -- TTS 스타일/톤 지시문
    content_type VARCHAR(80) NOT NULL, -- 파일 MIME 타입, 예: audio/mpeg
    object_key VARCHAR(500) NOT NULL, -- 스토리지 객체 키, 예: S3 object key
    file_url TEXT NOT NULL, -- 캐시된 오디오 파일 접근 URL
    byte_size BIGINT NOT NULL, -- 오디오 파일 크기 바이트 단위
    hit_count INT NOT NULL DEFAULT 0, -- 해당 캐시 사용 횟수
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- 캐시 생성 시각
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() -- 캐시 마지막 갱신 시각
);

/* =========================================================
   4. Indexes
   ========================================================= */

CREATE INDEX idx_user_job_categories_job_category_id
    ON user_job_categories (job_category_id, user_id); -- 직업/산업군 기준 사용자 조회 최적화

CREATE UNIQUE INDEX ux_job_categories_code
    ON job_categories (code)
    WHERE code IS NOT NULL; -- 직업/산업군 코드 중복 방지, NULL 기존 데이터 허용

CREATE INDEX idx_country_aliases_normalized_alias
    ON country_aliases (normalized_alias); -- 정규화 국가 별칭 기반 국가 매칭 최적화

CREATE INDEX idx_country_aliases_country_id
    ON country_aliases (country_id); -- 국가별 별칭 목록 조회 최적화

CREATE INDEX idx_user_interest_topics_user_id
    ON user_interest_topics (user_id); -- 사용자 기준 관심 토픽 조회 최적화

CREATE INDEX idx_user_interest_topics_topic_id
    ON user_interest_topics (topic_id, user_id); -- 관심 토픽 기준 사용자 조회 최적화

CREATE INDEX idx_user_asset_topics_topic_id
    ON user_asset_topics (topic_id, user_id); -- 자산 토픽 기준 사용자 조회 최적화

CREATE UNIQUE INDEX ux_topics_code
    ON topics (code)
    WHERE code IS NOT NULL; -- 토픽 코드 중복 방지, NULL 기존 데이터 허용

CREATE UNIQUE INDEX ux_user_personas_default
    ON user_personas (user_id)
    WHERE is_default = TRUE; -- 사용자별 기본 페르소나는 하나만 허용

CREATE INDEX idx_persona_job_categories_job_category_id
    ON persona_job_categories (job_category_id, persona_id); -- 직업/산업군 기준 페르소나 조회 최적화

CREATE INDEX idx_persona_interest_topics_topic_id
    ON persona_interest_topics (topic_id, persona_id); -- 관심 토픽 기준 페르소나 조회 최적화

CREATE INDEX idx_persona_asset_topics_topic_id
    ON persona_asset_topics (topic_id, persona_id); -- 자산 토픽 기준 페르소나 조회 최적화

CREATE INDEX idx_persona_issue_summaries_issue_id
    ON persona_issue_summaries (issue_id); -- 이슈 기준 페르소나 요약 조회 최적화

CREATE INDEX idx_company_keywords_category_active
    ON company_keywords (category, is_active, sort_order); -- 회사 키워드 분류/활성/정렬 조회 최적화

CREATE INDEX idx_persona_company_keywords_keyword_id
    ON persona_company_keywords (company_keyword_id, persona_id); -- 회사 키워드 기준 페르소나 조회 최적화

CREATE INDEX idx_news_sources_home_country_id
    ON news_sources (home_country_id); -- 국가 기준 뉴스 출처 조회 최적화

CREATE INDEX idx_issues_representative_country_id
    ON issues (representative_country_id, hot_score DESC); -- 대표 국가별 이슈 화제성 순위 조회 최적화

CREATE INDEX idx_issues_pipeline_run_id
    ON issues (pipeline_run_id, representative_country_id, hot_score DESC); -- 배치/국가별 이슈 화제성 순위 조회 최적화

CREATE INDEX idx_issues_parent_id
    ON issues (parent_id, hot_score DESC); -- 상위 이슈 기준 세부 이슈 화제성 순위 조회 최적화

CREATE INDEX idx_issues_issue_type
    ON issues (issue_type); -- ROOT/SUB 유형별 이슈 조회 최적화

CREATE INDEX idx_issue_summaries_status
    ON issue_summaries (status); -- 요약 생성 상태별 조회 최적화

CREATE INDEX idx_issue_summaries_prompt_status
    ON issue_summaries (prompt_version, status); -- 프롬프트 버전과 생성 상태 기준 요약 조회 최적화

CREATE INDEX idx_issue_summaries_prompt_source_hash
    ON issue_summaries (prompt_version, source_article_ids_hash); -- 프롬프트 버전별 근거 기사 변경 여부 조회 최적화

CREATE INDEX idx_articles_source_id
    ON articles (source_id); -- 출처 기준 기사 조회 최적화

CREATE INDEX idx_issue_articles_score
    ON issue_articles (issue_id, cluster_score DESC); -- 이슈별 핵심 기사(유사도 높은 순) 조회 최적화

CREATE INDEX idx_issue_articles_article_id
    ON issue_articles (article_id); -- 특정 기사가 속한 이슈 목록 조회 최적화

CREATE INDEX idx_prti_pipeline_run_id
    ON pipeline_run_top_issues (pipeline_run_id); -- 파이프라인 실행 기준 Top 이슈 스냅샷 조회 최적화

CREATE INDEX idx_prti_issue_id
    ON pipeline_run_top_issues (issue_id); -- 이슈 기준 Top 이슈 스냅샷 조회 최적화

CREATE INDEX idx_prti_country_run_rank
    ON pipeline_run_top_issues (country_id, pipeline_run_id, rank); -- 국가/실행/순위 기준 Top 이슈 조회 최적화

CREATE INDEX idx_articles_published_at
    ON articles (published_at DESC); -- 최신 기사 정렬/조회 최적화

CREATE INDEX idx_articles_title_translation_status
    ON articles (title_translation_status)
    WHERE title_translation_status IN ('PENDING', 'PROCESSING', 'FAILED'); -- 제목 번역 대기/처리/실패 기사 조회 최적화

CREATE INDEX idx_article_countries_country_id
    ON article_countries (country_id, article_id); -- 국가 기준 기사 조회 최적화

CREATE INDEX idx_article_topics_topic_id
    ON article_topics (topic_id, article_id); -- 토픽 기준 기사 조회 최적화

CREATE INDEX idx_issue_topics_topic_id
    ON issue_topics (topic_id, issue_id); -- 토픽 기준 이슈 조회 최적화

CREATE INDEX idx_issue_countries_issue_id_score
    ON issue_countries (issue_id, score DESC); -- 이슈별 관련 국가 점수순 조회 최적화

CREATE INDEX idx_issue_countries_country_id
    ON issue_countries (country_id, issue_id); -- 국가 기준 관련 이슈 조회 최적화

CREATE INDEX idx_issue_summary_articles_article_id
    ON issue_summary_articles (article_id); -- 기사 기준 이슈 요약 근거 조회 최적화

CREATE INDEX idx_pipeline_runs_run_at
    ON pipeline_runs (run_at DESC); -- 최신 완료 배치 조회 최적화

CREATE INDEX ix_issue_country_perspective_cache_updated_at
    ON issue_country_perspective_cache (updated_at DESC); -- 오래된 국가 관점 캐시 정리/조회 최적화

CREATE UNIQUE INDEX ux_weather_location_alias_unique
    ON weather_location_aliases (normalized_alias, latitude, longitude); -- 동일 정규화 별칭과 좌표 조합 중복 방지

CREATE INDEX ix_weather_location_alias_prefix
    ON weather_location_aliases (normalized_alias); -- 정규화 지역명 검색 최적화

CREATE UNIQUE INDEX ux_tts_voice_options_voice_key
    ON tts_voice_options (voice_key); -- 서비스 내부 음성 키 중복 방지

CREATE UNIQUE INDEX ux_tts_voice_options_provider_voice_id
    ON tts_voice_options (provider, provider_voice_id); -- 제공자별 음성 ID 중복 방지

CREATE UNIQUE INDEX ux_tts_voice_options_single_default
    ON tts_voice_options (is_default)
    WHERE is_default = TRUE; -- 기본 TTS 음성은 하나만 허용

CREATE INDEX ix_tts_voice_options_active_sort
    ON tts_voice_options (is_active, sort_order, id); -- 활성 음성 옵션 정렬 조회 최적화

CREATE INDEX ix_user_tts_voice_preferences_voice_option_id
    ON user_tts_voice_preferences (voice_option_id); -- 음성 옵션 기준 사용자 선호 설정 조회 최적화

CREATE UNIQUE INDEX ux_tts_audio_caches_cache_key
    ON tts_audio_caches (cache_key); -- 동일 TTS 입력/옵션 캐시 중복 생성 방지

CREATE INDEX ix_tts_audio_caches_created_at
    ON tts_audio_caches (created_at); -- 오래된 TTS 캐시 정리/조회 최적화

/* =========================================================
   5. Vector indexes
   ========================================================= */

CREATE INDEX idx_articles_embedding_hnsw
    ON articles USING hnsw (embedding vector_cosine_ops); -- 기사 임베딩 기반 유사도 검색 최적화

CREATE INDEX idx_issues_embedding_hnsw
    ON issues USING hnsw (embedding vector_cosine_ops); -- 이슈 임베딩 기반 유사도 검색 최적화
