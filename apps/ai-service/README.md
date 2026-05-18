# AI Service (FastAPI)

## 실행 방법 (로컬)

1. `.env` 파일 직접 생성:
- `AI_SERVICE_PORT`
- `LLM_PROVIDER`
- `GMS_CHAT_COMPLETIONS_URL`
- `GMS_KEY`
- `BRAVE_SEARCH_API_KEY`
- `BRAVE_SEARCH_URL`
- `BRAVE_SEARCH_TIMEOUT_SECONDS`
- `COMPANY_CONTEXT_DRAFT_MAX_RESULTS`
- `EMBEDDING_MODEL_WARMUP_ENABLED` (default: `true`)
- `EMBEDDING_MODEL_WARMUP_REQUIRED` (default: `false`)
- `EMBEDDING_MODEL_NAME` (default: `Qwen/Qwen3-Embedding-0.6B`)
- `EMBEDDING_MODEL_LOCAL_FILES_ONLY` (default: `false`)
- `EMBEDDING_MODEL_CACHE_FOLDER`
- `OPENAI_COMPANY_CONTEXT_DRAFT_MODEL`
- `OPENAI_COMPANY_CONTEXT_DRAFT_MAX_COMPLETION_TOKENS`
- `OPENAI_COMPANY_CONTEXT_DRAFT_REASONING_EFFORT`
- `OPENAI_COMPANY_CONTEXT_DRAFT_TIMEOUT_SECONDS`
- `OPENAI_MODEL`
- `OPENAI_NEWS_SUMMARY_MODEL`
- `OPENAI_NEWS_SUMMARY_MAX_COMPLETION_TOKENS`
- `OPENAI_NEWS_SUMMARY_REASONING_EFFORT`
- `OPENAI_NEWS_SUMMARY_REPAIR_MODEL`
- `OPENAI_NEWS_SUMMARY_REPAIR_MAX_COMPLETION_TOKENS`
- `OPENAI_NEWS_SUMMARY_REPAIR_REASONING_EFFORT`
- `OPENAI_TIMEOUT_SECONDS`
- `CHAT_INTENT_MIN_CONFIDENCE`
- `AI_SERVICE_CORS_ORIGINS`
- `OPENAI_API_KEY`
- `POSTGRES_HOST`
- `POSTGRES_PORT`
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `REDIS_HOST`
- `REDIS_PORT`
- `REDIS_PASSWORD`

2. 실행:

```cmd
run-dev.cmd
```

## API

- `GET /issues`
- `POST /summaries`
- `POST /summaries/news`
- `POST /personalization`
- `POST /personas/company-context/draft`
- `POST /chat/intent-parse`
- `POST /generate`

Example:

```cmd
curl -X POST http://localhost:8000/generate ^
  -H "Content-Type: application/json" ^
  -d "{\"prompt\":\"hello\"}"
```

News summary example:

```cmd
curl -X POST http://localhost:8000/summaries/news ^
  -H "Content-Type: application/json" ^
  -d "{\"issue_id\":\"issue-1\",\"issue_type\":\"ROOT\",\"title\":\"반도체 수출 호조\",\"keywords\":[\"반도체\",\"수출\"],\"articles\":[{\"id\":\"article-1\",\"title\":\"반도체 수출 증가\",\"content\":\"AI 메모리 수요로 반도체 수출이 늘었다.\"}]}"
```

Company context draft example:

```cmd
curl -X POST http://localhost:8000/personas/company-context/draft ^
  -H "Content-Type: application/json" ^
  -d "{\"companyName\":\"카카오\"}"
```
