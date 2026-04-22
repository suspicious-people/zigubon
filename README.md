# Earth Project

멀티 서비스 로컬 개발 환경 구성:

- Frontend: Next.js (`apps/frontend`)
- Backend: Spring Boot (`apps/backend`)
- AI Service: FastAPI (`apps/ai-service`)
- Infra: PostgreSQL, Redis (`infra/compose`)

## 1) 최초 준비

1. 인프라 환경변수 파일 준비:

- `infra/compose/.env`

필수 키:
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `REDIS_PASSWORD`

2. Docker 실행 확인:

```cmd
docker --version
docker compose version
```

## 2) 인프라만 Docker로 실행 + 앱 로컬 실행

PostgreSQL/Redis만 먼저 실행:

```cmd
cd infra\compose
docker compose up -d postgres redis
```

그 다음 서비스별 폴더에서 실행:

- Frontend: `apps/frontend/README.md`
- Backend: `apps/backend/README.md`
- AI Service: `apps/ai-service/README.md`

중지:

```cmd
cd infra\compose
docker compose down
```

## 3) 파일 위치

- Docker Compose (dev): `infra/compose/docker-compose.yml`
- Docker Compose (prod): `infra/compose/docker-compose.prod.yml`
- Infra 환경변수: `infra/compose/.env`
- Pre-commit 가이드: `docs/pre-commit.md`
