# 배포 버전 포팅 매뉴얼

> 본 문서는 GitLab 소스 클론 후 운영 서버에서 프로젝트를 빌드하고 배포하기 위한 설정값과 실행 절차를 정리한 문서입니다.

## 1. 배포 서버 구성

운영 배포는 Server A와 Server B를 분리하여 구성한다.

| 서버 | 역할 | 실행 서비스 |
| --- | --- | --- |
| Server A | 데이터/AI 서버 | PostgreSQL, Redis, AI Service, SonarQube |
| Server B | 웹/API 서버 | Backend, Frontend, Nginx, Certbot |

## 2. 배포 실행 환경

### 2.1 공통

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| 컨테이너 | Docker, Docker Compose v2 | 서비스 빌드 및 배포 |
| 배포 방식 | Docker Compose | 서버별 compose 파일 분리 |
| CI/CD | GitLab CI/CD | `master` 브랜치 push 시 자동 배포 |
| 알림 | Mattermost Webhook | 배포 성공/실패 알림 |

### 2.2 Server A

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| DB | PostgreSQL + pgvector | `pgvector/pgvector:pg16` |
| Cache | Redis | `redis:7-alpine` |
| AI Runtime | Python | Docker 기준 3.12 |
| AI Framework | FastAPI | 0.116.1 |
| AI WAS | Uvicorn | 0.35.0 |
| 정적 분석 | SonarQube | `sonarqube:lts-community` |
| SonarQube DB | PostgreSQL | `postgres:15` |

### 2.3 Server B

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| Backend Language | Java | JDK 21 |
| Backend Framework | Spring Boot | 3.5.13 |
| Backend WAS | Embedded Tomcat | Spring Boot 내장 WAS |
| Frontend Runtime | Node.js | Docker 기준 20-alpine |
| Frontend Framework | Next.js | 16.2.0 |
| Reverse Proxy | Nginx | `nginx:alpine` |
| SSL | Certbot, Let's Encrypt | `/etc/letsencrypt` 마운트 |

## 3. 배포 네트워크 및 포트

### 3.1 Server A

| 서비스 | 컨테이너명 | 포트 | 설명 |
| --- | --- | --- | --- |
| PostgreSQL | `zigubon-pg` | `5432` | Server B의 Backend/AI 접근 |
| Redis | `zigubon-redis` | `6379` | Server B의 Backend/AI 접근 |
| AI Service | `zigubon-ai` | `8000` | Backend에서 AI API 호출 |
| SonarQube | `sonarqube` | `9000` | 정적 분석 관리 UI |

Server A의 `5432`, `6379`, `8000` 포트는 compose 파일상 `0.0.0.0`으로 바인딩되어 있으므로, 방화벽에서 Server B의 IP만 접근 가능하도록 제한한다.

### 3.2 Server B

| 서비스 | 컨테이너명 | 외부 포트 | 설명 |
| --- | --- | --- | --- |
| Nginx | `zigubon-nginx` | `443` | HTTPS 진입점 |
| Backend | `zigubon-backend` | 내부 `8080` | Nginx가 `/api`로 프록시 |
| Frontend | `zigubon-frontend` | 내부 `3000` | Nginx가 `/` 및 `/api/bff`로 프록시 |
| Certbot | `zigubon-certbot` | 없음 | SSL 인증서 자동 갱신 |

현재 Nginx 설정은 80 포트를 사용하지 않고 HTTPS 443 포트만 사용한다.

## 4. 배포 파일 목록

| 파일 경로 | 용도 |
| --- | --- |
| `infra/compose/docker-compose.server-a.yml` | Server A 전용 compose 파일 |
| `infra/compose/docker-compose.server-b.yml` | Server B 전용 compose 파일 |
| `infra/compose/.env` | 서버별 compose 환경변수 |
| `apps/ai-service/.env` | Server A의 AI Service 환경변수 |
| `infra/nginx/nginx.conf` | Nginx 공통 설정 |
| `infra/nginx/conf.d/default.conf` | 운영 도메인 reverse proxy 설정 |
| `.gitlab-ci.yml` | GitLab CI/CD 검증 및 배포 파이프라인 |

## 5. 외부 서비스 키 발급처

| 환경변수 | 발급/확인 사이트 | 사용 목적 |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Google Cloud Console: `https://console.cloud.google.com/apis/credentials` | Google 소셜 로그인 |
| `GOOGLE_CLIENT_SECRET` | Google Cloud Console: `https://console.cloud.google.com/apis/credentials` | Google 소셜 로그인 |
| `GOOGLE_MAPS_API_KEY` | Google Cloud Console: `https://console.cloud.google.com/google/maps-apis/credentials` | 서버 라우트의 Google Maps API 호출 |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google Cloud Console: `https://console.cloud.google.com/google/maps-apis/credentials` | 브라우저의 Google Maps JavaScript API 호출 |
| `GOOGLE_API_KEY` | Google Cloud Console: `https://console.cloud.google.com/apis/credentials` | Gemini 또는 Google API 호출 |
| `YOUTUBE_API_KEY` | Google Cloud Console: `https://console.cloud.google.com/apis/credentials` | YouTube Data API v3 호출 |
| `KAKAO_CLIENT_ID` | Kakao Developers: `https://developers.kakao.com/console/app` | Kakao REST API 키 |
| `KAKAO_CLIENT_SECRET` | Kakao Developers: `https://developers.kakao.com/console/app` | Kakao Client Secret |
| `NAVER_CLIENT_ID` | Naver Developers: `https://developers.naver.com/apps/#/register` | Naver 소셜 로그인 |
| `NAVER_CLIENT_SECRET` | Naver Developers: `https://developers.naver.com/apps/#/register` | Naver 소셜 로그인 |
| `GMS_KEY` | SSAFY GMS: `https://gms.ssafy.io` | SSAFY GMS OpenAI 호환 API 호출 |
| `OPENAI_API_KEY` | OpenAI Platform: `https://platform.openai.com/api-keys` | OpenAI 직접 호출 시 사용 |
| `ELEVENLABS_API_KEY` | ElevenLabs: `https://elevenlabs.io/app/settings/api-keys` | TTS 음성 생성 |
| `GNEWS_API_KEY` | GNews: `https://gnews.io` | 해외 뉴스 수집 |
| `BRAVE_SEARCH_API_KEY` | Brave Search API: `https://api.search.brave.com/app/keys` | 회사/이슈 검색 근거 확인 |
| `R2_ACCOUNT_ID` | Cloudflare Dashboard: `https://dash.cloudflare.com` | Cloudflare R2 계정 식별 |
| `R2_ACCESS_KEY_ID` | Cloudflare Dashboard: `https://dash.cloudflare.com` | Cloudflare R2 접근 키 |
| `R2_SECRET_ACCESS_KEY` | Cloudflare Dashboard: `https://dash.cloudflare.com` | Cloudflare R2 시크릿 키 |
| `R2_BUCKET_NAME` | Cloudflare Dashboard: `https://dash.cloudflare.com` | TTS 캐시 저장 버킷 |
| `R2_PUBLIC_URL` | Cloudflare Dashboard: `https://dash.cloudflare.com` | R2 공개 접근 URL |
| `CERTBOT_EMAIL` | 운영 이메일 | Let's Encrypt 인증서 발급/갱신 알림 |
| `MATTERMOST_WEBHOOK_URL` | Mattermost Incoming Webhook | GitLab CI/CD 배포 알림 |

## 6. Server A 환경변수

### 6.1 Docker Compose 환경변수

파일 위치:

```text
infra/compose/.env
```

```env
POSTGRES_DB=zigubon
POSTGRES_USER=zigubon
POSTGRES_PASSWORD=
REDIS_PASSWORD=

SONAR_DB_USER=sonar
SONAR_DB_PASSWORD=
```

| 환경변수 | 예시값 | 설명 |
| --- | --- | --- |
| `POSTGRES_DB` | `zigubon` | 서비스 메인 DB명 |
| `POSTGRES_USER` | `zigubon` | 서비스 메인 DB 사용자명 |
| `POSTGRES_PASSWORD` | 운영 비밀번호 | 서비스 메인 DB 비밀번호 |
| `REDIS_PASSWORD` | 운영 비밀번호 | Redis 접속 비밀번호 |
| `SONAR_DB_USER` | `sonar` | SonarQube DB 사용자명 |
| `SONAR_DB_PASSWORD` | 운영 비밀번호 | SonarQube DB 비밀번호 |

### 6.2 AI Service 환경변수

파일 위치:

```text
apps/ai-service/.env
```

```env
AI_SERVICE_PORT=8000
OPENAI_API_KEY=
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=zigubon
POSTGRES_USER=
POSTGRES_PASSWORD=
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=
LLM_PROVIDER=gms_openai
GMS_CHAT_COMPLETIONS_URL=https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions
GMS_KEY=
OPENAI_MODEL=gpt-5-mini
OPENAI_INTENT_MODEL=gpt-5-nano
OPENAI_INTENT_REASONING_EFFORT=minimal
OPENAI_INTENT_MAX_COMPLETION_TOKENS=512
OPENAI_EXPLANATION_MODEL=gpt-5-mini
OPENAI_TIMEOUT_SECONDS=8
CHAT_INTENT_MIN_CONFIDENCE=0.6
CHAT_INTENT_CACHE_ENABLED=true
CHAT_INTENT_CACHE_TTL_SECONDS=86400
CHAT_INTENT_CACHE_MIN_CONFIDENCE=0.6
CHAT_INTENT_CACHE_VERSION=v1
AI_SERVICE_LOG_LEVEL=INFO
AI_SERVICE_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,https://zigubon.p-e.kr,https://zigubon.p-e.kr/
TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=
ELEVENLABS_MODEL_ID=eleven_multilingual_v2
ELEVENLABS_OUTPUT_FORMAT=mp3_44100_128
ELEVENLABS_LANGUAGE_CODE=ko
ELEVENLABS_APPLY_TEXT_NORMALIZATION=auto
ELEVENLABS_STABILITY=0.6
ELEVENLABS_SIMILARITY_BOOST=0.6
ELEVENLABS_STYLE=0
ELEVENLABS_SPEED=0.97
ELEVENLABS_USE_SPEAKER_BOOST=true
GNEWS_API_KEY=
GOOGLE_API_KEY=
GEMINI_MODEL=gemini-2.5-flash-lite
DATABASE_URL=postgresql+asyncpg://zigubon:zigubon1234@localhost:5432/zigubon
KOREA_TARGET_COUNT=30
USA_TARGET_COUNT=30
PIPELINE_SCHEDULER_ENABLED=true
YOUTUBE_API_KEY=
BRAVE_SEARCH_API_KEY=
```

| 환경변수 | 예시값 | 설명 |
| --- | --- | --- |
| `AI_SERVICE_PORT` | `8000` | FastAPI 서버 포트 |
| `OPENAI_API_KEY` | 발급값 입력 | OpenAI 직접 호출 시 사용하는 API 키 |
| `POSTGRES_HOST` | `postgres` | Docker 네트워크 내부 PostgreSQL 호스트 |
| `POSTGRES_PORT` | `5432` | PostgreSQL 포트 |
| `POSTGRES_DB` | `zigubon` | PostgreSQL DB명 |
| `POSTGRES_USER` | `zigubon` | PostgreSQL 사용자명 |
| `POSTGRES_PASSWORD` | 운영 비밀번호 | PostgreSQL 비밀번호 |
| `REDIS_HOST` | `redis` | Docker 네트워크 내부 Redis 호스트 |
| `REDIS_PORT` | `6379` | Redis 포트 |
| `REDIS_PASSWORD` | 운영 비밀번호 | Redis 비밀번호 |
| `LLM_PROVIDER` | `gms_openai` | LLM 호출 제공자 |
| `GMS_CHAT_COMPLETIONS_URL` | `https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions` | SSAFY GMS OpenAI 호환 Chat Completions URL |
| `GMS_KEY` | 발급값 입력 | SSAFY GMS API 키 |
| `OPENAI_MODEL` | `gpt-5-mini` | 기본 답변/요약 모델 |
| `OPENAI_INTENT_MODEL` | `gpt-5-nano` | 챗봇 의도 분류 모델 |
| `OPENAI_INTENT_REASONING_EFFORT` | `minimal` | 의도 분류 reasoning 설정 |
| `OPENAI_INTENT_MAX_COMPLETION_TOKENS` | `512` | 의도 분류 최대 출력 토큰 |
| `OPENAI_EXPLANATION_MODEL` | `gpt-5-mini` | 설명 생성 모델 |
| `OPENAI_TIMEOUT_SECONDS` | `8` | LLM 요청 타임아웃 |
| `CHAT_INTENT_MIN_CONFIDENCE` | `0.6` | 의도 분류 최소 신뢰도 |
| `CHAT_INTENT_CACHE_ENABLED` | `true` | 의도 분류 캐시 사용 여부 |
| `CHAT_INTENT_CACHE_TTL_SECONDS` | `86400` | 의도 분류 캐시 TTL |
| `CHAT_INTENT_CACHE_MIN_CONFIDENCE` | `0.6` | 캐시 저장 최소 신뢰도 |
| `CHAT_INTENT_CACHE_VERSION` | `v1` | 캐시 키 버전 |
| `AI_SERVICE_LOG_LEVEL` | `INFO` | 로그 레벨 |
| `AI_SERVICE_CORS_ORIGINS` | 운영 도메인 포함 | AI Service CORS 허용 Origin |
| `TTS_PROVIDER` | `elevenlabs` | TTS 제공자 |
| `ELEVENLABS_API_KEY` | 발급값 입력 | ElevenLabs API 키 |
| `ELEVENLABS_MODEL_ID` | `eleven_multilingual_v2` | ElevenLabs TTS 모델 |
| `ELEVENLABS_OUTPUT_FORMAT` | `mp3_44100_128` | TTS 출력 포맷 |
| `ELEVENLABS_LANGUAGE_CODE` | `ko` | TTS 언어 코드 |
| `ELEVENLABS_APPLY_TEXT_NORMALIZATION` | `auto` | 텍스트 정규화 옵션 |
| `ELEVENLABS_STABILITY` | `0.6` | 음성 안정성 |
| `ELEVENLABS_SIMILARITY_BOOST` | `0.6` | 음성 유사도 보정 |
| `ELEVENLABS_STYLE` | `0` | 스타일 강도 |
| `ELEVENLABS_SPEED` | `0.97` | 음성 속도 |
| `ELEVENLABS_USE_SPEAKER_BOOST` | `true` | 스피커 부스트 사용 여부 |
| `GNEWS_API_KEY` | 발급값 입력 | GNews 뉴스 수집 API 키 |
| `GOOGLE_API_KEY` | 발급값 입력 | Gemini 또는 Google API 키 |
| `GEMINI_MODEL` | `gemini-2.5-flash-lite` | Gemini 모델명 |
| `DATABASE_URL` | 운영 DB URL | SQLAlchemy/asyncpg 접속 URL |
| `KOREA_TARGET_COUNT` | `30` | 한국 뉴스 수집 목표 개수 |
| `USA_TARGET_COUNT` | `30` | 미국 뉴스 수집 목표 개수 |
| `PIPELINE_SCHEDULER_ENABLED` | `true` | 정각 자동 수집/클러스터링 실행 여부 |
| `YOUTUBE_API_KEY` | 발급값 입력 | YouTube Data API 키 |
| `BRAVE_SEARCH_API_KEY` | 발급값 입력 | Brave Search API 키 |

## 7. Server B 환경변수

파일 위치:

```text
infra/compose/.env
```

```env
POSTGRES_DB=zigubon
POSTGRES_USER=
POSTGRES_PASSWORD=
REDIS_PASSWORD=

SERVER_A_IP=
DOMAIN_NAME=
CERTBOT_EMAIL=

BACKEND_PORT=8080
SPRING_DATASOURCE_URL=jdbc:postgresql://${SERVER_A_IP}:5432/zigubon
SPRING_DATASOURCE_USERNAME=
SPRING_DATASOURCE_PASSWORD=
SPRING_DATA_REDIS_HOST=${SERVER_A_IP}
SPRING_DATA_REDIS_PORT=6379
SPRING_DATA_REDIS_PASSWORD=
AI_SERVICE_BASE_URL=http://${SERVER_A_IP}:8000

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
KAKAO_CLIENT_ID=
KAKAO_CLIENT_SECRET=
NAVER_CLIENT_ID=
NAVER_CLIENT_SECRET=
APP_FRONTEND_BASE_URL=https://${DOMAIN_NAME}
APP_SOCIAL_CALLBACK_PATH=/auth/callback/social
APP_JWT_SECRET=change_this_jwt_secret_to_32_chars_or_more
APP_JWT_EXPIRATION_SECONDS=86400

NEXT_PUBLIC_API_BASE_URL=https://${DOMAIN_NAME}/api
NEXT_PUBLIC_AI_BASE_URL=https://${DOMAIN_NAME}/ai
BFF_TARGET_BASE_URL=http://backend:8080
GOOGLE_MAPS_API_KEY=
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=

R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_PUBLIC_URL=
```

| 환경변수 | 예시값 | 설명 |
| --- | --- | --- |
| `POSTGRES_DB` | `zigubon` | Server A PostgreSQL DB명 |
| `POSTGRES_USER` | `zigubon` | Server A PostgreSQL 사용자명 |
| `POSTGRES_PASSWORD` | 운영 비밀번호 | Server A PostgreSQL 비밀번호 |
| `REDIS_PASSWORD` | 운영 비밀번호 | Server A Redis 비밀번호 |
| `SERVER_A_IP` | Server A 공인 IP | Server B에서 접근 가능한 Server A IP |
| `DOMAIN_NAME` | `zigubon.p-e.kr` | 운영 도메인 |
| `CERTBOT_EMAIL` | 운영 이메일 | Let's Encrypt 인증서 발급/갱신 이메일 |
| `BACKEND_PORT` | `8080` | Backend 서버 포트 |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://${SERVER_A_IP}:5432/zigubon` | Server A PostgreSQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `zigubon` | Backend DB 접속 사용자명 |
| `SPRING_DATASOURCE_PASSWORD` | 운영 비밀번호 | Backend DB 접속 비밀번호 |
| `SPRING_DATA_REDIS_HOST` | `${SERVER_A_IP}` | Server A Redis 호스트 |
| `SPRING_DATA_REDIS_PORT` | `6379` | Redis 포트 |
| `SPRING_DATA_REDIS_PASSWORD` | 운영 비밀번호 | Redis 비밀번호 |
| `AI_SERVICE_BASE_URL` | `http://${SERVER_A_IP}:8000` | Server A AI Service 주소 |
| `GOOGLE_CLIENT_ID` | 발급값 입력 | Google 소셜 로그인 Client ID |
| `GOOGLE_CLIENT_SECRET` | 발급값 입력 | Google 소셜 로그인 Client Secret |
| `KAKAO_CLIENT_ID` | 발급값 입력 | Kakao REST API 키 |
| `KAKAO_CLIENT_SECRET` | 발급값 입력 | Kakao Client Secret |
| `NAVER_CLIENT_ID` | 발급값 입력 | Naver Client ID |
| `NAVER_CLIENT_SECRET` | 발급값 입력 | Naver Client Secret |
| `APP_FRONTEND_BASE_URL` | `https://${DOMAIN_NAME}` | 로그인 완료 후 이동할 프론트엔드 주소 |
| `APP_SOCIAL_CALLBACK_PATH` | `/auth/callback/social` | 소셜 로그인 콜백 처리 경로 |
| `APP_JWT_SECRET` | 32자 이상 문자열 | JWT 서명 키 |
| `APP_JWT_EXPIRATION_SECONDS` | `86400` | JWT 만료 시간, 초 단위 |
| `NEXT_PUBLIC_API_BASE_URL` | `https://${DOMAIN_NAME}/api` | 브라우저에서 호출할 Backend API 주소 |
| `NEXT_PUBLIC_AI_BASE_URL` | `https://${DOMAIN_NAME}/ai` | 브라우저에서 호출할 AI API 주소 |
| `BFF_TARGET_BASE_URL` | `http://backend:8080` | Next.js BFF가 프록시할 Backend 컨테이너 주소 |
| `GOOGLE_MAPS_API_KEY` | 발급값 입력 | 서버 라우트에서 사용하는 Google Maps API 키 |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | 발급값 입력 | 브라우저 번들에 포함되는 Google Maps API 키 |
| `R2_ACCOUNT_ID` | 발급값 입력 | Cloudflare R2 계정 ID |
| `R2_ACCESS_KEY_ID` | 발급값 입력 | Cloudflare R2 액세스 키 ID |
| `R2_SECRET_ACCESS_KEY` | 발급값 입력 | Cloudflare R2 시크릿 키 |
| `R2_BUCKET_NAME` | 버킷명 입력 | TTS 캐시 저장 버킷명 |
| `R2_PUBLIC_URL` | R2 공개 URL | 저장된 TTS 파일 접근 URL |

## 8. Nginx 배포 설정

운영 Nginx 설정 파일:

```text
infra/nginx/conf.d/default.conf
```

운영 도메인:

```text
zigubon.p-e.kr
```

프록시 라우팅:

| 요청 경로 | 전달 대상 | 설명 |
| --- | --- | --- |
| `/` | `http://frontend:3000` | Next.js 화면 |
| `/api/bff` | `http://frontend:3000` | Next.js BFF API |
| `/api/flags` | `http://frontend:3000` | Frontend 플래그 API |
| `/api` | `http://backend:8080` | Spring Boot Backend API |

SSL 인증서 경로:

```text
/etc/letsencrypt/live/zigubon.p-e.kr/fullchain.pem
/etc/letsencrypt/live/zigubon.p-e.kr/privkey.pem
```

## 9. 배포 실행 방법

### 9.1 Server A 수동 배포

```cmd
cd infra\compose
docker compose -f docker-compose.server-a.yml up -d --build
```

Server A 배포 서비스:

| 서비스 | 설명 |
| --- | --- |
| `postgres` | 메인 PostgreSQL DB |
| `redis` | Redis 캐시 |
| `ai-service` | FastAPI AI 서버 |
| `sonarqube-db` | SonarQube 전용 DB |
| `sonarqube` | SonarQube 서버 |

### 9.2 Server B 수동 배포

```cmd
cd infra\compose
docker compose -f docker-compose.server-b.yml up -d --build
```

Nginx 설정 새로고침:

```cmd
docker compose -f docker-compose.server-b.yml exec -T nginx nginx -s reload
```

Server B 배포 서비스:

| 서비스 | 설명 |
| --- | --- |
| `backend` | Spring Boot Backend |
| `frontend` | Next.js Frontend |
| `nginx` | HTTPS Reverse Proxy |
| `certbot` | SSL 인증서 갱신 |

## 10. GitLab CI/CD 배포 설정

배포 파이프라인은 `.gitlab-ci.yml`에 정의되어 있다.

### 10.1 파이프라인 실행 조건

| 조건 | 실행 내용 |
| --- | --- |
| Merge Request | validate 파이프라인 실행 |
| `develop` 브랜치 push | validate 파이프라인 실행 |
| `master` 브랜치 push | deploy 파이프라인 실행 |
| 그 외 브랜치 push | 파이프라인 실행하지 않음 |

### 10.2 GitLab CI/CD 변수

GitLab 프로젝트의 CI/CD Variables에 다음 값을 등록한다.

| 변수명 | 설명 |
| --- | --- |
| `SSH_PRIVATE_KEY_SERVER_A` | Server A SSH 접속용 Private Key를 base64 인코딩한 값 |
| `SSH_PRIVATE_KEY_SERVER_B` | Server B SSH 접속용 Private Key를 base64 인코딩한 값 |
| `SERVER_A_HOST` | Server A IP 주소 또는 도메인 |
| `SERVER_B_HOST` | Server B IP 주소 또는 도메인 |
| `EC2_USER` | 서버 접속 유저명, 예: `ubuntu` |
| `MATTERMOST_WEBHOOK_URL` | Mattermost 배포 알림 Webhook URL |

### 10.3 자동 배포 흐름

1. `master` 브랜치에 push한다.
2. GitLab CI/CD가 Server A와 Server B에 SSH로 접속한다.
3. 각 서버의 `$HOME/S14P31A406` 디렉토리에서 최신 `master` 코드를 가져온다.
4. Server A는 `docker-compose.server-a.yml`로 DB/Redis/AI/SonarQube를 빌드 및 재기동한다.
5. Server B는 `docker-compose.server-b.yml`로 Backend/Frontend/Nginx/Certbot을 빌드 및 재기동한다.
6. Server B의 Nginx를 reload한다.
7. 사용하지 않는 Docker 이미지를 정리한다.
8. Mattermost로 배포 결과를 전송한다.

## 11. 배포 시 주의사항

- Server A의 `5432`, `6379`, `8000` 포트는 Server B에서만 접근할 수 있도록 방화벽을 제한한다.
- Server B의 외부 진입점은 HTTPS `443` 포트이다.
- 운영 도메인 `DOMAIN_NAME`과 Nginx `server_name`은 동일해야 한다.
- `NEXT_PUBLIC_`으로 시작하는 값은 Frontend 빌드 시점에 브라우저 번들에 포함된다.
- `NEXT_PUBLIC_API_BASE_URL`, `APP_FRONTEND_BASE_URL`, OAuth Redirect URI는 운영 도메인 기준으로 맞춘다.
- `SPRING_DATASOURCE_PASSWORD`, `POSTGRES_PASSWORD`, `DATABASE_URL`의 DB 계정 정보는 서로 일치해야 한다.
- `SPRING_DATA_REDIS_PASSWORD`, `REDIS_PASSWORD`는 같은 Redis를 바라보므로 동일한 값을 사용한다.
- `PIPELINE_SCHEDULER_ENABLED=true`이면 AI Service가 운영 환경에서 정각 자동 수집/클러스터링을 수행한다.
- SSL 인증서는 Server B의 `/etc/letsencrypt`에 위치하며, Certbot 컨테이너가 12시간마다 갱신을 시도한다.
- 최초 배포 전 두 서버 모두 `$HOME/S14P31A406` 경로에 프로젝트가 clone되어 있어야 한다.
