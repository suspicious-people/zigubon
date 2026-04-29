-- PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

/* =========================================================
   1. Users / profile / topics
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
    provider_nickname VARCHAR(255),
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

/* =========================================================
   2. News sources / articles / issues
   ========================================================= */

CREATE TABLE news_sources (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    domain VARCHAR(255) NOT NULL UNIQUE,
    home_country_id BIGINT REFERENCES countries(id) ON DELETE SET NULL,
    language_code VARCHAR(10),
    ingest_type VARCHAR(20) NOT NULL DEFAULT 'API'
        CHECK (ingest_type IN ('API', 'RSS', 'CRAWLING', 'MANUAL')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title_ko VARCHAR(300) NOT NULL,
    summary_ko TEXT,
    background_ko TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'RESOLVED', 'ARCHIVED')),
    first_detected_at TIMESTAMPTZ,
    last_detected_at TIMESTAMPTZ,
    representative_country_id BIGINT REFERENCES countries(id) ON DELETE SET NULL,
    hot_score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    article_count INT NOT NULL DEFAULT 0,
    embedding VECTOR(1536),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sub_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    title_ko VARCHAR(300) NOT NULL,
    summary_ko TEXT,
    first_detected_at TIMESTAMPTZ,
    last_detected_at TIMESTAMPTZ,
    hot_score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    article_count INT NOT NULL DEFAULT 0,
    embedding VECTOR(1536),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id BIGINT NOT NULL REFERENCES news_sources(id) ON DELETE RESTRICT,
    external_id VARCHAR(255),
    url TEXT NOT NULL,
    category VARCHAR(100),
    original_language VARCHAR(10),
    original_title TEXT NOT NULL,
    original_content TEXT,
    translated_title_ko TEXT,
    translated_content_ko TEXT,
    summary_ko TEXT,
    thumbnail_url TEXT,
    published_at TIMESTAMPTZ,
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sub_issue_id UUID REFERENCES sub_issues(id) ON DELETE SET NULL,
    cluster_score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    processing_status VARCHAR(20) NOT NULL DEFAULT 'RAW'
        CHECK (processing_status IN ('RAW', 'TRANSLATED', 'SUMMARIZED', 'CLUSTERED', 'FAILED')),
    embedding VECTOR(384),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (url),
    UNIQUE (source_id, external_id)
);

CREATE TABLE article_countries (
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'MENTIONED'
        CHECK (role IN ('PRIMARY', 'AFFECTED', 'MENTIONED')),
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (article_id, country_id, role)
);

CREATE TABLE article_topics (
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (article_id, topic_id)
);

CREATE TABLE issue_topics (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (issue_id, topic_id)
);

/* =========================================================
   3. Runtime cache tables
   ========================================================= */

CREATE TABLE weather_location_aliases (
    id BIGSERIAL PRIMARY KEY,
    alias VARCHAR(200) NOT NULL,
    normalized_alias VARCHAR(200) NOT NULL,
    city_name VARCHAR(200) NOT NULL,
    country_name VARCHAR(200),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    timezone VARCHAR(120),
    source VARCHAR(30) NOT NULL DEFAULT 'user_selection',
    hit_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tts_audio_caches (
    id BIGSERIAL PRIMARY KEY,
    cache_key CHAR(64) NOT NULL,
    input_text TEXT NOT NULL,
    normalized_input TEXT NOT NULL,
    model VARCHAR(80) NOT NULL,
    voice VARCHAR(40) NOT NULL,
    response_format VARCHAR(20) NOT NULL,
    instructions TEXT,
    content_type VARCHAR(80) NOT NULL,
    object_key VARCHAR(500) NOT NULL,
    file_url TEXT NOT NULL,
    byte_size BIGINT NOT NULL,
    hit_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

/* =========================================================
   4. Indexes
   ========================================================= */

CREATE INDEX idx_user_job_categories_job_category_id
    ON user_job_categories (job_category_id, user_id);

CREATE INDEX idx_user_interest_topics_user_id
    ON user_interest_topics (user_id);

CREATE INDEX idx_user_interest_topics_topic_id
    ON user_interest_topics (topic_id, user_id);

CREATE INDEX idx_user_asset_topics_topic_id
    ON user_asset_topics (topic_id, user_id);

CREATE INDEX idx_news_sources_home_country_id
    ON news_sources (home_country_id);

CREATE INDEX idx_issues_representative_country_id
    ON issues (representative_country_id, hot_score DESC);

CREATE INDEX idx_sub_issues_issue_id
    ON sub_issues (issue_id);

CREATE INDEX idx_articles_source_id
    ON articles (source_id);

CREATE INDEX idx_articles_sub_issue_id
    ON articles (sub_issue_id);

CREATE INDEX idx_articles_published_at
    ON articles (published_at DESC);

CREATE INDEX idx_articles_processing_status
    ON articles (processing_status);

CREATE INDEX idx_article_countries_country_id
    ON article_countries (country_id, article_id);

CREATE INDEX idx_article_topics_topic_id
    ON article_topics (topic_id, article_id);

CREATE INDEX idx_issue_topics_topic_id
    ON issue_topics (topic_id, issue_id);

CREATE UNIQUE INDEX ux_weather_location_alias_unique
    ON weather_location_aliases (normalized_alias, latitude, longitude);

CREATE INDEX ix_weather_location_alias_prefix
    ON weather_location_aliases (normalized_alias);

CREATE UNIQUE INDEX ux_tts_audio_caches_cache_key
    ON tts_audio_caches (cache_key);

CREATE INDEX ix_tts_audio_caches_created_at
    ON tts_audio_caches (created_at);

/* =========================================================
   5. Vector indexes
   ========================================================= */

CREATE INDEX idx_articles_embedding_hnsw
    ON articles USING hnsw (embedding vector_cosine_ops);

CREATE INDEX idx_sub_issues_embedding_hnsw
    ON sub_issues USING hnsw (embedding vector_cosine_ops);

CREATE INDEX idx_issues_embedding_hnsw
    ON issues USING hnsw (embedding vector_cosine_ops);
