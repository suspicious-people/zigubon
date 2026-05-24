CREATE TABLE IF NOT EXISTS issue_country_articles (
    issue_id UUID NOT NULL,
    country_id BIGINT NOT NULL,
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (issue_id, country_id, article_id),
    CONSTRAINT fk_issue_country_articles_issue_country
        FOREIGN KEY (issue_id, country_id)
        REFERENCES issue_countries(issue_id, country_id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_issue_country_articles_article_id
    ON issue_country_articles (article_id);

CREATE INDEX IF NOT EXISTS idx_issue_country_articles_issue_country
    ON issue_country_articles (issue_id, country_id);
