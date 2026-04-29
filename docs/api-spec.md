# API 명세서

작성 기준: 2026-04-29 현재 코드

## 1. 서비스 구성

| 구분         | 기본 주소                       | 설명                                                    |
| ------------ | ------------------------------- | ------------------------------------------------------- |
| Frontend BFF | `http://localhost:3000/api/bff` | Next.js Route Handler. 브라우저가 호출하는 1차 API 계층 |
| Backend API  | `http://localhost:8080/api`     | Spring Boot. 인증, 날씨, AI 게이트웨이, 헬스 체크       |
| AI Service   | `http://localhost:8000`         | FastAPI. 챗봇 의도 분석, TTS, 요약/추천 내부 서비스     |

## 2. 공통 규칙

### 2.1 Backend 공통 응답

Backend API는 대부분 아래 래퍼를 사용한다.

```json
{
  "success": true,
  "data": {}
}
```

에러 응답:

```json
{
  "success": false,
  "error": {
    "code": "HTTP-400",
    "message": "에러 메시지"
  }
}
```

### 2.2 인증

- Spring Security 설정상 모든 URL은 `permitAll`이지만, 일부 API는 컨트롤러 내부에서 access token을 직접 파싱한다.
- access token 전달 방식:
  - `Authorization: Bearer {accessToken}`
  - 또는 access token 쿠키
- refresh token은 refresh/logout 처리 시 쿠키에서 읽는다.
- OAuth 로그인 성공 시 백엔드는 access token, refresh token 쿠키를 설정하고 프론트 콜백 URL로 redirect한다.

### 2.3 추적 헤더

AI 관련 API는 아래 헤더를 선택적으로 전달한다.

| 헤더                 | 설명                                                                  |
| -------------------- | --------------------------------------------------------------------- |
| `x-request-id`       | 요청 식별자. 없으면 백엔드에서 생성                                   |
| `x-chatbot-trace-id` | 챗봇 추적 식별자. 없으면 `x-request-id` 사용                          |
| `x-user-id`          | AI 내부 호출용 사용자 식별자. 백엔드는 JWT가 있으면 JWT userId를 사용 |

## 3. Backend API

### 3.1 Ping

#### GET `/api/ping`

Backend 헬스 체크.

응답 `data`:

| 필드        | 타입   | 설명        |
| ----------- | ------ | ----------- |
| `message`   | string | 상태 메시지 |
| `timestamp` | string | 서버 시간   |

#### GET `/api/ping/ai`

Backend에서 AI Service 연결 상태를 확인한다.

응답 `data`:

| 필드         | 타입        | 설명                             |
| ------------ | ----------- | -------------------------------- |
| `reachable`  | boolean     | AI Service 도달 가능 여부        |
| `httpStatus` | number/null | AI Service HTTP 상태 코드        |
| `aiStatus`   | string/null | AI Service `/health`의 `status`  |
| `aiService`  | string/null | AI Service `/health`의 `service` |
| `detail`     | string/null | 실패 상세                        |
| `checkedAt`  | string      | 확인 시각                        |

### 3.2 Auth

#### GET `/api/auth/social/{provider}/start`

소셜 로그인 시작 URL. OAuth authorization endpoint로 redirect한다.

Path:

| 이름       | 타입   | 필수 | 설명                               |
| ---------- | ------ | ---- | ---------------------------------- |
| `provider` | string | Y    | `google`, `kakao`, `naver` 중 하나 |

응답:

| 상태      | 설명                                              |
| --------- | ------------------------------------------------- |
| `302/3xx` | `/api/oauth2/authorization/{provider}`로 redirect |
| `404`     | 지원하지 않는 provider                            |

#### GET `/api/auth/users/{userId}/summary`

사용자 요약 정보를 조회한다.

Path:

| 이름     | 타입         | 필수 | 설명      |
| -------- | ------------ | ---- | --------- |
| `userId` | string(UUID) | Y    | 사용자 ID |

Query:

| 이름       | 타입   | 필수 | 설명               |
| ---------- | ------ | ---- | ------------------ |
| `provider` | string | N    | 소셜 provider 필터 |

응답 `data`:

| 필드               | 타입        | 설명            |
| ------------------ | ----------- | --------------- |
| `userId`           | string      | 사용자 ID       |
| `userRole`         | string      | 사용자 역할     |
| `providerEmail`    | string/null | provider 이메일 |
| `providerNickname` | string/null | provider 닉네임 |

#### POST `/api/auth/social/link/confirm`

가입 대기 상태의 소셜 계정을 기존 사용자에게 연결한다. 성공 시 member session 쿠키를 재발급한다.

요청:

```json
{
  "sourceUserId": "uuid",
  "sourceProvider": "google",
  "targetUserId": "uuid"
}
```

비고:

- source access token은 요청 body로 받지 않고 access token 쿠키에서 읽는다.
- 성공 시 access/refresh token은 HttpOnly cookie로 내려가며 JSON 응답에는 token을 포함하지 않는다.

응답 `data`:

| 필드             | 타입   | 설명             |
| ---------------- | ------ | ---------------- |
| `userId`         | string | 연결된 사용자 ID |
| `userRole`       | string | 사용자 역할      |
| `linkedProvider` | string | 연결된 provider  |

#### POST `/api/auth/social/signup/complete`

소셜 신규 가입을 완료한다. 성공 시 member session 쿠키를 발급한다.

비고:

- request body는 사용하지 않는다.
- signup pending access token은 요청 body로 받지 않고 access token 쿠키에서 읽는다.
- 성공 시 access/refresh token은 HttpOnly cookie로 내려가며 JSON 응답에는 token을 포함하지 않는다.

응답 `data`: `SocialLinkConfirmResponse`

#### POST `/api/auth/refresh`

refresh token 쿠키로 세션을 갱신하고 access/refresh token 쿠키를 다시 설정한다.

응답 `data`:

```json
{
  "userId": "uuid",
  "email": "",
  "roles": ["MEMBER"]
}
```

#### POST `/api/auth/logout`

refresh token을 폐기하고 인증 쿠키를 제거한다.

응답:

```json
{
  "success": true
}
```

#### GET `/api/auth/me`

현재 access token 기준 사용자 정보를 조회한다.

헤더:

| 이름            | 필수 | 설명                                                  |
| --------------- | ---- | ----------------------------------------------------- |
| `Authorization` | N    | `Bearer {accessToken}`. 없으면 access token 쿠키 사용 |

응답 `data`:

```json
{
  "userId": "uuid",
  "email": "",
  "roles": ["MEMBER"]
}
```

### 3.3 Weather

#### GET `/api/weather/search`

지역명을 검색한다. 먼저 저장된 alias를 조회하고, 없으면 Open-Meteo Geocoding API를 호출한다.

Query:

| 이름    | 타입   | 필수 | 설명   |
| ------- | ------ | ---- | ------ |
| `query` | string | Y    | 검색어 |

응답 `data`: `WeatherLocationResponse[]`

```json
[
  {
    "name": "Seoul",
    "country": "South Korea",
    "latitude": 37.6,
    "longitude": 127.0,
    "timezone": "Asia/Seoul"
  }
]
```

#### GET `/api/weather/resolve`

저장된 alias 기준으로 지역을 단건 resolve한다.

Query:

| 이름    | 타입   | 필수 | 설명   |
| ------- | ------ | ---- | ------ |
| `query` | string | Y    | 검색어 |

응답 `data`: `WeatherLocationResponse` 또는 `null`

#### GET `/api/weather/today`

오늘 날씨를 조회한다.

Query:

| 이름           | 타입   | 필수   | 설명                                           |
| -------------- | ------ | ------ | ---------------------------------------------- |
| `city`         | string | N      | 도시명. 제공 시 geocoding 후 첫 번째 결과 사용 |
| `latitude`     | number | 조건부 | 위도. `city`가 없으면 필수                     |
| `longitude`    | number | 조건부 | 경도. `city`가 없으면 필수                     |
| `searchQuery`  | string | N      | alias 저장용 원 검색어                         |
| `locationName` | string | N      | 응답 location 이름 override 및 alias 저장용    |
| `country`      | string | N      | 응답 location 국가 override 및 alias 저장용    |
| `timezone`     | string | N      | timezone 힌트                                  |

응답 `data`: `WeatherTodayResponse`

```json
{
  "location": {
    "name": "Seoul",
    "country": "South Korea",
    "latitude": 37.6,
    "longitude": 127.0,
    "timezone": "Asia/Seoul"
  },
  "current": {
    "temperature": 18.3,
    "apparentTemperature": 17.8,
    "observedAt": "2026-04-29T19:00"
  },
  "temperature": {
    "max": 22.1,
    "min": 12.4
  },
  "weather": {
    "code": 1,
    "key": "CLOUDY",
    "label": "흐림",
    "icon": "cloud"
  },
  "precipitationProbability": 20.0,
  "humidity": 54.0,
  "precipitation": 0.0,
  "windSpeed": 3.2,
  "sunTimes": {
    "sunrise": "2026-04-29T05:40",
    "sunset": "2026-04-29T19:18"
  },
  "hourlyForecast": [
    {
      "time": "2026-04-29T19:00",
      "temperature": 18.3,
      "precipitationProbability": 20.0,
      "precipitation": 0.0,
      "weather": {
        "code": 1,
        "key": "CLOUDY",
        "label": "흐림",
        "icon": "cloud"
      }
    }
  ]
}
```

#### GET `/api/weather/speech-summary`

오늘 날씨를 조회한 뒤 AI Service에 음성 브리핑 문장을 요청한다. AI 호출 실패 시 기본 문장으로 fallback한다.

Query:

| 이름           | 타입   | 필수   | 설명                   |
| -------------- | ------ | ------ | ---------------------- |
| `city`         | string | N      | 도시명                 |
| `latitude`     | number | 조건부 | 위도                   |
| `longitude`    | number | 조건부 | 경도                   |
| `searchQuery`  | string | N      | alias 저장용 원 검색어 |
| `locationName` | string | N      | 지역명                 |
| `country`      | string | N      | 국가명                 |
| `timezone`     | string | N      | timezone 힌트          |

헤더:

| 이름                 | 필수 | 설명         |
| -------------------- | ---- | ------------ |
| `x-request-id`       | N    | 요청 식별자  |
| `x-chatbot-trace-id` | N    | 챗봇 추적 ID |
| `x-user-id`          | N    | 사용자 ID    |

응답 `data`:

```json
{
  "speechText": "오늘 서울은 구름이 많고 선선한 봄 날씨입니다."
}
```

### 3.4 AI Gateway

#### POST `/api/ai/chat/intent`

챗봇 메시지의 의도를 분석한다. Backend가 AI Service `/chat/intent-parse`로 전달한다.

요청:

```json
{
  "message": "오늘 서울 날씨 알려줘",
  "context": {
    "previous_intent": "WEATHER",
    "previous_weather_location_name": "서울",
    "active_country_id": "KR"
  }
}
```

요청 필드:

| 필드                                     | 타입        | 필수 | 설명                            |
| ---------------------------------------- | ----------- | ---- | ------------------------------- |
| `message`                                | string      | Y    | 사용자 메시지. blank면 `AI-400` |
| `context.previous_intent`                | string/null | N    | 이전 intent                     |
| `context.previous_weather_location_name` | string/null | N    | 이전 날씨 지역명                |
| `context.active_country_id`              | string/null | N    | 현재 선택 국가 ID               |

응답 `data`:

```json
{
  "actions": [
    {
      "intent": "WEATHER",
      "raw_segment": "오늘 서울 날씨",
      "params": {
        "location_name": "서울",
        "date_text": "오늘",
        "relevance_scope": null,
        "ranking_scope": null,
        "ranking_period": null
      }
    }
  ],
  "confidence": 0.92,
  "fallback_recommended": false,
  "source": "llm"
}
```

Intent 값:

| 값                | 설명           |
| ----------------- | -------------- |
| `GREETING`        | 인사           |
| `PERSONAL_ISSUE`  | 개인 관련 이슈 |
| `WORLD_TOP_ISSUE` | 세계 주요 이슈 |
| `WEATHER`         | 날씨           |
| `UNKNOWN`         | 분류 불가      |

#### POST `/api/ai/chat/speech`

챗봇 답변 텍스트를 음성으로 합성한다. Backend에서 R2 기반 TTS 캐시를 먼저 확인하고, 없으면 AI Service `/chat/speech`로 전달한다.

요청:

```json
{
  "input": "오늘 서울은 구름이 많고 선선합니다.",
  "instructions": "차분한 한국어 음성으로 읽어주세요."
}
```

요청 필드:

| 필드           | 타입        | 필수 | 설명                                 |
| -------------- | ----------- | ---- | ------------------------------------ |
| `input`        | string      | Y    | 음성 합성할 텍스트. blank면 `AI-400` |
| `instructions` | string/null | N    | 음성 지시문                          |

응답:

| 항목          | 값                 |
| ------------- | ------------------ |
| Content-Type  | `audio/mpeg`       |
| Body          | binary audio bytes |
| Cache-Control | `no-store`         |

## 4. AI Service API

AI Service는 Backend 내부 호출용 성격이 강하다. FastAPI 기본 문서 URL은 `/docs`, OpenAPI JSON은 `/openapi.json`이다.

### 4.1 Health

#### GET `/health`

응답:

```json
{
  "status": "ok",
  "service": "ai-service"
}
```

#### GET `/health/dependencies`

Postgres/Redis DSN 문자열을 반환한다.

응답:

```json
{
  "postgres": "postgresql://...",
  "redis": "redis://..."
}
```

### 4.2 Chat

#### POST `/chat/intent-parse`

챗봇 의도 분석.

요청/응답은 Backend `POST /api/ai/chat/intent`의 payload와 동일하다. 단, 응답은 `ApiResponse` 래퍼 없이 `IntentParseResult`를 바로 반환한다.

에러:

| 상태  | 설명                                            |
| ----- | ----------------------------------------------- |
| `422` | Pydantic validation 실패                        |
| `503` | LLM 호출 실패, 설정 누락, 예기치 않은 처리 실패 |

#### POST `/chat/speech`

TTS 음성 합성.

요청:

```json
{
  "input": "읽을 텍스트",
  "provider": "openai",
  "model": "optional-model",
  "voice": "optional-voice",
  "response_format": "mp3",
  "instructions": "optional-instructions"
}
```

응답:

| 항목         | 값                                                                   |
| ------------ | -------------------------------------------------------------------- |
| Content-Type | `audio/mpeg`, `audio/wav`, `audio/pcm`, `audio/aac`, `audio/flac` 등 |
| Body         | binary audio bytes                                                   |

에러:

| 상태  | 설명                              |
| ----- | --------------------------------- |
| `422` | `input` 누락 또는 빈 문자열       |
| `503` | TTS provider 호출 실패, 설정 누락 |

#### POST `/chat/weather-speech-summary`

날씨 데이터로 한국어 음성 브리핑 문장을 생성한다.

요청:

```json
{
  "weather": {
    "location": {
      "name": "Seoul",
      "country": "South Korea",
      "latitude": 37.6,
      "longitude": 127.0,
      "timezone": "Asia/Seoul"
    },
    "current": {
      "temperature": 18.3,
      "apparentTemperature": 17.8,
      "observedAt": "2026-04-29T19:00"
    },
    "temperature": {
      "max": 22.1,
      "min": 12.4
    },
    "weather": {
      "code": 1,
      "key": "CLOUDY",
      "label": "흐림",
      "icon": "cloud"
    },
    "precipitationProbability": 20.0,
    "humidity": 54.0,
    "precipitation": 0.0,
    "windSpeed": 3.2,
    "sunTimes": {
      "sunrise": "2026-04-29T05:40",
      "sunset": "2026-04-29T19:18"
    },
    "hourlyForecast": []
  }
}
```

응답:

```json
{
  "speechText": "오늘 서울은 구름이 많고 선선한 봄 날씨입니다."
}
```

### 4.3 Issue / Summary / Personalization

#### GET `/issues`

이슈 클러스터 목록을 반환한다.

응답:

```json
[
  {
    "id": "issue-id",
    "title": "이슈 제목",
    "summary": "이슈 요약"
  }
]
```

#### POST `/summaries`

이슈 요약을 생성한다.

요청:

```json
{
  "issue_id": "issue-id",
  "language": "ko"
}
```

응답:

```json
{
  "issue_id": "issue-id",
  "summary": "요약 내용"
}
```

#### POST `/personalization`

사용자 관심사와 이슈 ID 목록으로 추천 점수를 계산한다.

요청:

```json
{
  "user_id": "user-id",
  "interests": ["경제", "기후"],
  "issue_ids": ["issue-1", "issue-2"]
}
```

응답:

```json
{
  "user_id": "user-id",
  "recommendations": [
    {
      "issue_id": "issue-1",
      "score": 0.87
    }
  ]
}
```

### 4.4 Generate

#### POST `/generate`

개발용 stub 성격의 생성 API.

요청:

```json
{
  "prompt": "hello"
}
```

응답:

```json
{
  "provider": "stub",
  "output": "[stub] hello"
}
```

## 5. Frontend BFF API

브라우저는 주로 `/api/bff/**`를 호출한다. 대부분 Backend API로 proxy한다.

### 5.1 Backend로 프록시되는 BFF

| Method | Frontend BFF                           | Backend 대상                       |
| ------ | -------------------------------------- | ---------------------------------- |
| GET    | `/api/bff/ping`                        | `/api/ping`                        |
| GET    | `/api/bff/ping/ai`                     | `/api/ping/ai`                     |
| GET    | `/api/bff/auth/me`                     | `/api/auth/me`                     |
| POST   | `/api/bff/auth/refresh`                | `/api/auth/refresh`                |
| POST   | `/api/bff/auth/logout`                 | `/api/auth/logout`                 |
| GET    | `/api/bff/auth/users/{userId}/summary` | `/api/auth/users/{userId}/summary` |
| POST   | `/api/bff/auth/social/link/confirm`    | `/api/auth/social/link/confirm`    |
| POST   | `/api/bff/auth/social/signup/complete` | `/api/auth/social/signup/complete` |
| POST   | `/api/bff/chat/intent`                 | `/api/ai/chat/intent`              |
| POST   | `/api/bff/chat/speech`                 | `/api/ai/chat/speech`              |
| GET    | `/api/bff/weather/search`              | `/api/weather/search`              |
| GET    | `/api/bff/weather/resolve`             | `/api/weather/resolve`             |
| GET    | `/api/bff/weather/today`               | `/api/weather/today`               |
| GET    | `/api/bff/weather/speech-summary`      | `/api/weather/speech-summary`      |

### 5.2 Redirect BFF

#### GET `/api/bff/auth/social/{provider}/start`

지원 provider면 Backend OAuth 시작 URL로 `307` redirect한다.

| provider | 지원 여부 |
| -------- | --------- |
| `google` | 지원      |
| `kakao`  | 지원      |
| `naver`  | 지원      |

지원하지 않는 provider:

```json
{
  "message": "Unsupported social provider."
}
```

### 5.3 Frontend 자체 구현 BFF

#### GET `/api/bff/place-search`

Google Places Text Search API를 호출한다.

Query:

| 이름 | 타입   | 필수 | 설명   |
| ---- | ------ | ---- | ------ |
| `q`  | string | Y    | 검색어 |

환경변수:

| 이름                  | 설명                  |
| --------------------- | --------------------- |
| `GOOGLE_MAPS_API_KEY` | Google Places API key |

응답:

```json
{
  "results": [
    {
      "id": "place-id",
      "name": "장소명",
      "address": "주소",
      "lat": 37.5,
      "lng": 127.0,
      "primaryType": "locality"
    }
  ]
}
```

에러:

| 상태             | 설명                                             |
| ---------------- | ------------------------------------------------ |
| `400`            | `q` 누락                                         |
| `500`            | `GOOGLE_MAPS_API_KEY` 누락 또는 예기치 않은 오류 |
| Google 응답 상태 | Google Places API 호출 실패                      |

### 5.4 BFF 라우트는 있으나 현재 Backend 구현이 확인되지 않은 항목

아래 BFF 라우트는 현재 프론트에 존재하고 Backend로 프록시하지만, 현재 Spring controller에는 대응 엔드포인트가 없다.

| Method | Frontend BFF                     | Backend 대상                   |
| ------ | -------------------------------- | ------------------------------ |
| GET    | `/api/bff/admin/overview`        | `/api/admin/overview`          |
| GET    | `/api/bff/article`               | `/api/articles`                |
| GET    | `/api/bff/globe`                 | `/api/globe`                   |
| GET    | `/api/bff/issue`                 | `/api/issues`                  |
| GET    | `/api/bff/issue/{issueId}`       | `/api/issues/{issueId}`        |
| GET    | `/api/bff/country/{countryCode}` | `/api/countries/{countryCode}` |
| GET    | `/api/bff/personalization`       | `/api/personalization`         |
| POST   | `/api/bff/personalization`       | `/api/personalization`         |

## 6. 주요 에러 코드

| 코드       | HTTP 상태 | 발생 위치          | 설명                                    |
| ---------- | --------- | ------------------ | --------------------------------------- |
| `HTTP-400` | 400       | Backend            | 잘못된 요청 파라미터 또는 body          |
| `HTTP-401` | 401       | Backend Auth       | access token 누락/부적합, signup 미완료 |
| `HTTP-404` | 404       | Backend            | 리소스 또는 provider 없음               |
| `HTTP-502` | 502       | Backend Weather    | 외부 날씨 API 실패 또는 응답 형식 오류  |
| `AI-400`   | 400       | Backend AI Gateway | AI 요청 필수값 누락                     |
| `AI-502`   | 502       | Backend AI Gateway | AI Service 응답이 비정상                |
| `AI-503`   | 503       | Backend AI Gateway | AI Service 연결 불가                    |
| `AI-504`   | 504       | Backend AI Gateway | AI Service timeout                      |
| `AI-500`   | 502       | Backend AI Gateway | AI Service upstream 에러                |
| `VAL-001`  | 400       | Backend            | Spring validation 실패                  |
| `SYS-001`  | 500       | Backend            | 처리되지 않은 서버 오류                 |
