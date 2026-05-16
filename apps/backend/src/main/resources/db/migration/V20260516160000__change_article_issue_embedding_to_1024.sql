-- Qwen3-Embedding-0.6B MRL 1024차원으로 변경
-- articles, issues 임베딩 컬럼만 변경 (user_onboarding_embeddings 제외)

DROP INDEX IF EXISTS idx_articles_embedding_hnsw;
DROP INDEX IF EXISTS idx_issues_embedding_hnsw;

UPDATE articles SET embedding = NULL WHERE embedding IS NOT NULL;
UPDATE issues SET embedding = NULL WHERE embedding IS NOT NULL;

ALTER TABLE articles ALTER COLUMN embedding TYPE VECTOR(1024);
ALTER TABLE issues ALTER COLUMN embedding TYPE VECTOR(1024);

CREATE INDEX IF NOT EXISTS idx_articles_embedding_hnsw ON articles USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_issues_embedding_hnsw ON issues USING hnsw (embedding vector_cosine_ops);
