ALTER TABLE articles DROP COLUMN IF EXISTS issue_id;
ALTER TABLE articles DROP COLUMN IF EXISTS cluster_score;
ALTER TABLE articles DROP COLUMN IF EXISTS processing_status;

CREATE TABLE issue_articles (
   issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
   article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
   cluster_score NUMERIC(10, 4) NOT NULL DEFAULT 1.0,
   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
   PRIMARY KEY (issue_id, article_id)
);

CREATE INDEX idx_issue_articles_score ON issue_articles (issue_id, cluster_score DESC);
CREATE INDEX idx_issue_articles_article_id ON issue_articles (article_id);