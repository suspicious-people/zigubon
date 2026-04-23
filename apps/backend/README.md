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
- `GOOGLE_CLIENT_ID` (Google OAuth Client ID)
- `GOOGLE_CLIENT_SECRET` (Google OAuth Client Secret)
- `KAKAO_CLIENT_ID` (Kakao REST API Key)
- `KAKAO_CLIENT_SECRET` (Kakao Client Secret, 사용 시 설정)
- `NAVER_CLIENT_ID` (Naver Client ID)
- `NAVER_CLIENT_SECRET` (Naver Client Secret)
- `APP_FRONTEND_BASE_URL` (예: `http://localhost:3000`)
- `APP_SOCIAL_CALLBACK_PATH` (기본값: `/auth/callback/social`)
- `APP_JWT_SECRET` (JWT 서명 시크릿, 32자 이상 권장)
- `APP_JWT_EXPIRATION_SECONDS` (기본값: `86400`)
