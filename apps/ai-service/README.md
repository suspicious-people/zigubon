# AI Service (FastAPI)

## 실행 방법 (로컬)

1. `.env` 파일 직접 생성:
- `AI_SERVICE_PORT`
- `LLM_PROVIDER`
- `GMS_CHAT_COMPLETIONS_URL`
- `GMS_KEY`
- `OPENAI_MODEL`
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

3. 헬스 체크:

```cmd
curl http://localhost:8000/health
```

## API

- `GET /health`
- `GET /health/dependencies`
- `GET /issues`
- `POST /summaries`
- `POST /personalization`
- `POST /chat/intent-parse`
- `POST /generate`

Example:

```cmd
curl -X POST http://localhost:8000/generate ^
  -H "Content-Type: application/json" ^
  -d "{\"prompt\":\"hello\"}"
```
