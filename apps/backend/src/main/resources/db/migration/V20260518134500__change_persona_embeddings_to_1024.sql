-- Qwen3-Embedding-0.6B 1024차원 기준으로 사용자/페르소나 임베딩 컬럼 정렬
-- 기존 384차원 임베딩은 issues.embedding(1024)과 비교할 수 없으므로 비운 뒤 재생성한다.

ALTER TABLE user_onboarding_embeddings ALTER COLUMN embedding DROP NOT NULL;
ALTER TABLE persona_embeddings ALTER COLUMN embedding DROP NOT NULL;

UPDATE user_onboarding_embeddings SET embedding = NULL WHERE embedding IS NOT NULL;
UPDATE persona_embeddings SET embedding = NULL WHERE embedding IS NOT NULL;

ALTER TABLE user_onboarding_embeddings ALTER COLUMN embedding TYPE VECTOR(1024);
ALTER TABLE persona_embeddings ALTER COLUMN embedding TYPE VECTOR(1024);

UPDATE user_onboarding_embeddings
SET embedding_hash = REPEAT('0', 64),
    updated_at = NOW()
WHERE embedding_hash <> REPEAT('0', 64);

UPDATE persona_embeddings
SET embedding_hash = REPEAT('0', 64),
    updated_at = NOW()
WHERE embedding_hash <> REPEAT('0', 64);
