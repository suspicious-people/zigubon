# Backend (Spring Boot)

## 실행 방법 (로컬)

필수:

- JDK 21

1. 실행:

```cmd
run-dev.cmd
```

또는 수동 실행:

```cmd
gradlew.bat bootRun
```

기본 포트: `8080`

## 환경변수

`apps/backend/.env` 또는 시스템 환경변수로 설정:

- `BACKEND_PORT`
- `SPRING_DATASOURCE_URL`
- `SPRING_DATASOURCE_USERNAME`
- `SPRING_DATASOURCE_PASSWORD`
- `SPRING_DATA_REDIS_HOST`
- `SPRING_DATA_REDIS_PORT`
- `SPRING_DATA_REDIS_PASSWORD`
- `AI_SERVICE_BASE_URL` (예: `http://localhost:8000`)
