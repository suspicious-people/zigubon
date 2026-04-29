/* =========================================================
   News sources / issues / articles
   ========================================================= */

CREATE TABLE IF NOT EXISTS news_sources (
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

CREATE TABLE IF NOT EXISTS issues (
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

CREATE TABLE IF NOT EXISTS sub_issues (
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

CREATE TABLE IF NOT EXISTS articles (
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

CREATE TABLE IF NOT EXISTS article_countries (
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'MENTIONED'
        CHECK (role IN ('PRIMARY', 'AFFECTED', 'MENTIONED')),
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (article_id, country_id, role)
);

CREATE TABLE IF NOT EXISTS article_topics (
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (article_id, topic_id)
);

CREATE TABLE IF NOT EXISTS issue_topics (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    score NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (issue_id, topic_id)
);

/* =========================================================
   Relational indexes
   ========================================================= */

CREATE INDEX IF NOT EXISTS idx_user_job_categories_job_category_id
    ON user_job_categories (job_category_id, user_id);

CREATE INDEX IF NOT EXISTS idx_user_interest_topics_user_id
    ON user_interest_topics (user_id);

CREATE INDEX IF NOT EXISTS idx_user_interest_topics_topic_id
    ON user_interest_topics (topic_id, user_id);

CREATE INDEX IF NOT EXISTS idx_user_asset_topics_topic_id
    ON user_asset_topics (topic_id, user_id);

CREATE INDEX IF NOT EXISTS idx_news_sources_home_country_id
    ON news_sources (home_country_id);

CREATE INDEX IF NOT EXISTS idx_issues_representative_country_id
    ON issues (representative_country_id, hot_score DESC);

CREATE INDEX IF NOT EXISTS idx_sub_issues_issue_id
    ON sub_issues (issue_id);

CREATE INDEX IF NOT EXISTS idx_articles_source_id
    ON articles (source_id);

CREATE INDEX IF NOT EXISTS idx_articles_sub_issue_id
    ON articles (sub_issue_id);

CREATE INDEX IF NOT EXISTS idx_articles_published_at
    ON articles (published_at DESC);

CREATE INDEX IF NOT EXISTS idx_articles_processing_status
    ON articles (processing_status);

CREATE INDEX IF NOT EXISTS idx_article_countries_country_id
    ON article_countries (country_id, article_id);

CREATE INDEX IF NOT EXISTS idx_article_topics_topic_id
    ON article_topics (topic_id, article_id);

CREATE INDEX IF NOT EXISTS idx_issue_topics_topic_id
    ON issue_topics (topic_id, issue_id);

/* =========================================================
   Vector indexes
   ========================================================= */

CREATE INDEX IF NOT EXISTS idx_articles_embedding_hnsw
    ON articles USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_sub_issues_embedding_hnsw
    ON sub_issues USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_issues_embedding_hnsw
    ON issues USING hnsw (embedding vector_cosine_ops);
