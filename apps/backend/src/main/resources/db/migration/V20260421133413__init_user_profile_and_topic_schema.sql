-- PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS vector;   -- for pgvector

/* =========================================================
   1. Users / Profile / Topics
   ========================================================= */

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE', 'DELETED')),
    user_role VARCHAR(20) NOT NULL DEFAULT 'USER'
        CHECK (user_role IN ('USER', 'ADMIN')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_social_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(20) NOT NULL CHECK (provider IN ('GOOGLE', 'KAKAO', 'NAVER')),
    provider_user_id VARCHAR(255) NOT NULL,
    provider_email VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, provider_user_id)
);

CREATE TABLE job_categories (
    id BIGSERIAL PRIMARY KEY,
    parent_id BIGINT REFERENCES job_categories(id) ON DELETE SET NULL,
    category_type VARCHAR(20) NOT NULL CHECK (category_type IN ('ROLE', 'INDUSTRY')),
    name_ko VARCHAR(100) NOT NULL,
    name_en VARCHAR(100),
    depth INT NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE countries (
    id BIGSERIAL PRIMARY KEY,
    iso2 VARCHAR(2) NOT NULL UNIQUE,
    iso3 VARCHAR(3) NOT NULL UNIQUE,
    name_ko VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    region_name VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    age_group VARCHAR(20) CHECK (age_group IN ('TEENS', '20S', '30S', '40S', '50S', '60S_PLUS')),
    career_status VARCHAR(30) NOT NULL CHECK (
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
            'OTHER'
        )
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_job_categories (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_category_id BIGINT NOT NULL REFERENCES job_categories(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, job_category_id)
);

CREATE TABLE topics (
    id BIGSERIAL PRIMARY KEY,
    parent_id BIGINT REFERENCES topics(id) ON DELETE SET NULL,
    category VARCHAR(30) NOT NULL CHECK (category IN ('INTEREST', 'ASSET', 'ISSUE')),
    name_ko VARCHAR(100) NOT NULL,
    name_en VARCHAR(100),
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE user_asset_topics (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, topic_id)
);

CREATE TABLE user_interest_topics (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, topic_id)
);
