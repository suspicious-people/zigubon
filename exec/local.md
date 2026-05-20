# 로컬 버전 포팅 매뉴얼

> 본 문서는 GitLab 소스 클론 후 로컬 환경에서 프로젝트를 빌드하고 실행하기 위한 설정값과 실행 절차를 정리한 문서입니다.

## 1. 로컬 실행 환경

### 1.1 공통 인프라

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| OS | Windows | `run-dev.cmd` 기준 |
| 컨테이너 | Docker, Docker Compose | PostgreSQL, Redis 실행 |
| DB | PostgreSQL + pgvector | `pgvector/pgvector:pg16` |
| Cache | Redis | `redis:7-alpine` |

### 1.2 Backend

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| Language | Java | JDK 21 |
| Framework | Spring Boot | 3.5.13 |
| Build Tool | Gradle Wrapper | `apps/backend/gradlew.bat` |
| WAS | Embedded Tomcat | Spring Boot 내장 WAS |
| 기본 포트 | Backend API | `8080` |

### 1.3 Frontend

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| Runtime | Node.js | 20 권장 |
| Package Manager | pnpm | Docker 기준 10.28.1 |
| Framework | Next.js | 16.2.0 |
| 기본 포트 | Next.js Dev Server | `3000` |

### 1.4 AI Service

| 구분 | 사용 항목 | 버전 및 설정 |
| --- | --- | --- |
| Language | Python | Docker 기준 3.12 |
| Framework | FastAPI | 0.116.1 |
| WAS | Uvicorn | 0.35.0 |
| Browser Runtime | Playwright Chromium | 뉴스 수집 및 크롤링 |
| 기본 포트 | AI API | `8000` |

## 2. 로컬 실행 순서

### 2.1 PostgreSQL, Redis 실행

```cmd
cd infra\compose
docker compose up -d
```

### 2.2 Backend 실행

```cmd
cd apps\backend
run-dev.cmd
```

Gradle로 직접 실행하는 경우:

```cmd
cd apps\backend
gradlew.bat bootRun
```

### 2.3 AI Service 실행

```cmd
cd apps\ai-service
run-dev.cmd
```

### 2.4 Frontend 실행

```cmd
cd apps\frontend
pnpm install
pnpm dev
```

로컬 접속 주소:

```text
http://localhost:3000
```

## 3. 로컬 환경변수 파일 목록

| 파일 경로 | 용도 |
| --- | --- |
| `apps/backend/.env` | Spring Boot 서버, OAuth, JWT, R2, DB/Redis 접속 설정 |
| `apps/frontend/.env.local` | Next.js 클라이언트 및 BFF 설정, Google Maps 키 |
| `infra/compose/.env` | Docker Compose 기반 PostgreSQL/Redis 초기 설정 |
| `apps/ai-service/.env` | FastAPI AI 서버, LLM, TTS, 뉴스 API, DB/Redis 설정 |

## 4. 외부 서비스 키 발급처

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

## 5. Backend 환경변수

파일 위치:

```text
apps/backend/.env
```

```env
BACKEND_PORT=8080
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/zigubon
SPRING_DATASOURCE_USERNAME=
SPRING_DATASOURCE_PASSWORD=
SPRING_DATA_REDIS_HOST=localhost
SPRING_DATA_REDIS_PORT=6379
SPRING_DATA_REDIS_PASSWORD=
AI_SERVICE_BASE_URL=http://localhost:8000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
KAKAO_CLIENT_ID=
KAKAO_CLIENT_SECRET=
NAVER_CLIENT_ID=
NAVER_CLIENT_SECRET=
APP_FRONTEND_BASE_URL=http://localhost:3000
APP_SOCIAL_CALLBACK_PATH=/auth/callback/social
APP_JWT_SECRET=change_this_jwt_secret_to_32_chars_or_more
APP_JWT_EXPIRATION_SECONDS=86400
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=zigubon
R2_PUBLIC_URL=
```

| 환경변수 | 로컬 예시값 | 설명 |
| --- | --- | --- |
| `BACKEND_PORT` | `8080` | Spring Boot 서버 포트 |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/zigubon` | PostgreSQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `zigubon` | PostgreSQL 사용자명 |
| `SPRING_DATASOURCE_PASSWORD` | `zigubon1234` | PostgreSQL 비밀번호 |
| `SPRING_DATA_REDIS_HOST` | `localhost` | Redis 호스트 |
| `SPRING_DATA_REDIS_PORT` | `6379` | Redis 포트 |
| `SPRING_DATA_REDIS_PASSWORD` | Redis 비밀번호 | `infra/compose/.env`의 `REDIS_PASSWORD`와 동일 |
| `AI_SERVICE_BASE_URL` | `http://localhost:8000` | AI Service 호출 주소 |
| `GOOGLE_CLIENT_ID` | 발급값 입력 | Google 소셜 로그인 Client ID |
| `GOOGLE_CLIENT_SECRET` | 발급값 입력 | Google 소셜 로그인 Client Secret |
| `KAKAO_CLIENT_ID` | 발급값 입력 | Kakao REST API 키 |
| `KAKAO_CLIENT_SECRET` | 발급값 입력 | Kakao Client Secret |
| `NAVER_CLIENT_ID` | 발급값 입력 | Naver Client ID |
| `NAVER_CLIENT_SECRET` | 발급값 입력 | Naver Client Secret |
| `APP_FRONTEND_BASE_URL` | `http://localhost:3000` | 로그인 완료 후 이동할 프론트엔드 주소 |
| `APP_SOCIAL_CALLBACK_PATH` | `/auth/callback/social` | 소셜 로그인 콜백 처리 경로 |
| `APP_JWT_SECRET` | 32자 이상 문자열 | JWT 서명 키 |
| `APP_JWT_EXPIRATION_SECONDS` | `86400` | JWT 만료 시간, 초 단위 |
| `R2_ACCOUNT_ID` | 발급값 입력 | Cloudflare R2 계정 ID |
| `R2_ACCESS_KEY_ID` | 발급값 입력 | Cloudflare R2 액세스 키 ID |
| `R2_SECRET_ACCESS_KEY` | 발급값 입력 | Cloudflare R2 시크릿 키 |
| `R2_BUCKET_NAME` | `zigubon` | TTS 캐시 저장 버킷명 |
| `R2_PUBLIC_URL` | R2 공개 URL | 저장된 TTS 파일 접근 URL |

## 6. Frontend 환경변수

파일 위치:

```text
apps/frontend/.env.local
```

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080
NEXT_PUBLIC_AI_BASE_URL=http://localhost:8000
BFF_TARGET_BASE_URL=http://localhost:8080
GOOGLE_MAPS_API_KEY=
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
```

| 환경변수 | 로컬 예시값 | 설명 |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8080` | 브라우저에서 호출할 Backend 주소 |
| `NEXT_PUBLIC_AI_BASE_URL` | `http://localhost:8000` | 브라우저에서 호출할 AI Service 주소 |
| `BFF_TARGET_BASE_URL` | `http://localhost:8080` | Next.js BFF가 프록시할 Backend 주소 |
| `GOOGLE_MAPS_API_KEY` | 발급값 입력 | 서버 라우트에서 사용하는 Google Maps API 키 |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | 발급값 입력 | 브라우저 번들에 포함되는 Google Maps API 키 |

## 7. Docker Compose 환경변수

파일 위치:

```text
infra/compose/.env
```

```env
POSTGRES_DB=
POSTGRES_USER=
POSTGRES_PASSWORD=
REDIS_PASSWORD=
```

| 환경변수 | 로컬 예시값 | 설명 |
| --- | --- | --- |
| `POSTGRES_DB` | `zigubon` | 생성할 PostgreSQL DB명 |
| `POSTGRES_USER` | `zigubon` | 생성할 PostgreSQL 사용자명 |
| `POSTGRES_PASSWORD` | `zigubon1234` | 생성할 PostgreSQL 비밀번호 |
| `REDIS_PASSWORD` | Redis 비밀번호 | Redis `requirepass` 값 |

## 8. AI Service 환경변수

파일 위치:

```text
apps/ai-service/.env
```

```env
AI_SERVICE_PORT=8000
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
AI_SERVICE_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
OPENAI_API_KEY=
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=zigubon
POSTGRES_USER=
POSTGRES_PASSWORD=
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_TIMEOUT_MS=50
REDIS_PASSWORD=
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
CLUSTERING_VISUALIZATION_ENABLED=true
PIPELINE_SCHEDULER_ENABLED=false
YOUTUBE_API_KEY=
BRAVE_SEARCH_API_KEY=
```

| 환경변수 | 로컬 예시값 | 설명 |
| --- | --- | --- |
| `AI_SERVICE_PORT` | `8000` | FastAPI 서버 포트 |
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
| `AI_SERVICE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | FastAPI CORS 허용 Origin |
| `OPENAI_API_KEY` | 발급값 입력 | OpenAI 직접 호출 시 사용하는 API 키 |
| `POSTGRES_HOST` | `localhost` | PostgreSQL 호스트 |
| `POSTGRES_PORT` | `5432` | PostgreSQL 포트 |
| `POSTGRES_DB` | `zigubon` | PostgreSQL DB명 |
| `POSTGRES_USER` | `zigubon` | PostgreSQL 사용자명 |
| `POSTGRES_PASSWORD` | `zigubon1234` | PostgreSQL 비밀번호 |
| `REDIS_HOST` | `localhost` | Redis 호스트 |
| `REDIS_PORT` | `6379` | Redis 포트 |
| `REDIS_TIMEOUT_MS` | `50` | Redis 연결 타임아웃 |
| `REDIS_PASSWORD` | Redis 비밀번호 | `infra/compose/.env`와 동일 |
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
| `DATABASE_URL` | `postgresql+asyncpg://zigubon:zigubon1234@localhost:5432/zigubon` | SQLAlchemy/asyncpg 접속 URL |
| `KOREA_TARGET_COUNT` | `30` | 한국 뉴스 수집 목표 개수 |
| `USA_TARGET_COUNT` | `30` | 미국 뉴스 수집 목표 개수 |
| `CLUSTERING_VISUALIZATION_ENABLED` | `true` | 클러스터링 시각화 HTML 생성 여부 |
| `PIPELINE_SCHEDULER_ENABLED` | `false` | 정각 자동 파이프라인 실행 여부 |
| `YOUTUBE_API_KEY` | 발급값 입력 | YouTube Data API 키 |
| `BRAVE_SEARCH_API_KEY` | 발급값 입력 | Brave Search API 키 |

## 9. 환경변수 작성 시 주의사항

- `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`의 DB 계정 정보는 서로 일치해야 한다.
- `SPRING_DATA_REDIS_PASSWORD`, `REDIS_PASSWORD`는 같은 Redis를 바라보므로 동일한 값을 사용한다.
- OAuth 콜백은 Backend 기준 `/api/login/oauth2/code/{registrationId}`로 처리된다.
- 소셜 로그인 완료 후 Frontend의 `APP_SOCIAL_CALLBACK_PATH`로 이동한다.
- `NEXT_PUBLIC_`으로 시작하는 값은 브라우저 번들에 포함되므로 서버 전용 비밀키를 넣지 않는다.
- 로컬 개발에서 자동 수집/클러스터링이 불필요하면 `PIPELINE_SCHEDULER_ENABLED=false`를 유지한다.
