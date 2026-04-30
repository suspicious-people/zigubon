/* =========================================================
   Summary source article link tables
   ========================================================= */

CREATE TABLE IF NOT EXISTS issue_summary_articles (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    source_rank INT NOT NULL CHECK (source_rank > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (issue_id, article_id),
    UNIQUE (issue_id, source_rank)
);

CREATE TABLE IF NOT EXISTS sub_issue_summary_articles (
    sub_issue_id UUID NOT NULL REFERENCES sub_issues(id) ON DELETE CASCADE,
    article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    source_rank INT NOT NULL CHECK (source_rank > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (sub_issue_id, article_id),
    UNIQUE (sub_issue_id, source_rank)
);

CREATE INDEX IF NOT EXISTS idx_issue_summary_articles_article_id
    ON issue_summary_articles (article_id);

CREATE INDEX IF NOT EXISTS idx_sub_issue_summary_articles_article_id
    ON sub_issue_summary_articles (article_id);
