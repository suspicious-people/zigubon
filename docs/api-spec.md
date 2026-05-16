# API 명세서

작성 기준: 2026-05-06 현재 코드

## 1. 서비스 구성

| 구분         | 기본 주소                       | 설명                                                               |
| ------------ | ------------------------------- | ------------------------------------------------------------------ |
| Frontend BFF | `http://localhost:3000/api/bff` | Next.js Route Handler. 브라우저가 호출하는 1차 API 계층            |
| Backend API  | `http://localhost:8080/api`     | Spring Boot. 인증, 날씨, 이슈 피드, 챗봇, AI 게이트웨이, 헬스 체크 |
| AI Service   | `http://localhost:8000`         | FastAPI. 챗봇 의도 분석, TTS, 요약/추천 내부 서비스                |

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

소셜 신규 가입을 완료한다. 성공 시 member session 쿠키를 발급하고, 요청한 관점에 따라 기본 페르소나를 생성한다.

비고:

- signup pending access token은 요청 body로 받지 않고 access token 쿠키에서 읽는다.
- 성공 시 access/refresh token은 HttpOnly cookie로 내려가며 JSON 응답에는 token을 포함하지 않는다.
- `perspectiveType`이 없으면 기존 호환성을 위해 `PERSON`으로 처리한다.

개인 관점 요청:

```json
{
  "linkedProvider": "google",
  "onboarding": {
    "perspectiveType": "PERSON",
    "personaName": "민준 관점",
    "userProfile": {
      "careerStatus": "EMPLOYED",
      "explanationLevel": "GENERAL"
    },
    "jobCategories": {
      "roles": [{ "code": "ROLE_TECH", "label": "기술 / 개발 / 엔지니어링" }],
      "industries": []
    },
    "interestTopics": [{ "code": "INTEREST_AI", "label": "AI" }],
    "assetTopics": []
  }
}
```

기업 관점 요청:

```json
{
  "linkedProvider": "google",
  "onboarding": {
    "perspectiveType": "COMPANY",
    "personaName": "HL만도",
    "companyProfile": {
      "companyName": "HL만도",
      "companyContext": "HL만도는 자동차 부품과 모빌리티 기술을 다루며..."
    },
    "userProfile": {
      "explanationLevel": "GENERAL"
    },
    "jobCategories": null,
    "interestTopics": [],
    "assetTopics": []
  }
}
```

응답 `data`: `SocialLinkConfirmResponse`

#### POST `/api/auth/signup/company-context/draft`

회원가입 완료 전 signup pending access token 상태에서 기업명 기반 회사 설명 초안을 생성한다. 내부적으로 AI Service의 Brave Search 기반 초안 생성 API를 호출하며, 초안은 저장하지 않는다.

요청:

```json
{
  "companyName": "HL만도"
}
```

응답 `data`: `CompanyContextDraftResponse`

```json
{
  "companyName": "HL만도",
  "suggestedPersonaName": "HL만도 기업 담당자",
  "companyContext": "HL만도는 첨단 자동차 부품과 모빌리티 신사업을 추진하는...",
  "extractedContext": {
    "industries": ["자동차 부품", "모빌리티/자율주행"],
    "businessModel": ["부품 제조", "클라우드 기반 데이터 서비스"],
    "customers": ["자동차 제조사"],
    "sensitiveIssues": ["정보보호·프라이버시"],
    "businessRisks": ["규제·보안 컴플라이언스 리스크"],
    "opportunities": ["자율주행 원격 진단 시장 확대"]
  },
  "sources": [],
  "warnings": []
}
```

에러:

| 상태  | 설명                                  |
| ----- | ------------------------------------- |
| `400` | 회사명 누락 또는 형식 오류            |
| `401` | signup pending access token 없음      |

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

### 3.4 Personas

#### POST `/api/personas/company-context/draft`

회사명을 기반으로 AI Service의 Brave Search 기반 초안 생성 API를 호출한다. 생성된 초안은 저장하지 않으며, 사용자가 검토 및 수정한 뒤 기존 `POST /api/personas` 기업 페르소나 생성 API의 `companyProfile.companyContext`로 저장한다.

인증:

- access token 필요

요청:

```json
{
  "companyName": "카카오"
}
```

응답 `data`:

```json
{
  "companyName": "카카오",
  "suggestedPersonaName": "카카오 관점",
  "companyContext": "카카오는 국내 주요 IT 플랫폼 기업으로, 메신저, 콘텐츠, 커머스, 금융, 모빌리티 등 다양한 디지털 서비스를 운영합니다. 플랫폼 규제, 개인정보 보호, 광고 시장 변화, AI 서비스 경쟁, 콘텐츠 산업 변화에 민감합니다.",
  "extractedContext": {
    "industries": ["IT", "플랫폼", "콘텐츠", "커머스", "금융"],
    "businessModel": ["디지털 플랫폼", "광고", "콘텐츠", "커머스"],
    "customers": ["일반 사용자", "광고주", "콘텐츠 소비자", "소상공인"],
    "sensitiveIssues": ["플랫폼 규제", "개인정보 보호", "AI 경쟁", "광고 시장 변화"],
    "businessRisks": ["규제 강화", "수익성 악화", "서비스 신뢰도 하락"],
    "opportunities": ["AI 서비스 확대", "콘텐츠 사업 성장", "글로벌 진출"]
  },
  "sources": [
    {
      "title": "회사 공식 소개",
      "url": "https://example.com",
      "sourceType": "OFFICIAL"
    }
  ],
  "warnings": []
}
```

fallback:

- Brave Search API Key 누락, 검색 실패, AI Service 연결 실패, LLM 실패 시에도 서버 오류 대신 `warnings`가 포함된 수정 필요 초안을 반환한다.
- `sources`가 비어 있을 수 있으며, 이 경우 사용자가 회사 설명을 직접 보완해야 한다.

에러:

| 상태  | 설명                                  |
| ----- | ------------------------------------- |
| `400` | `companyName` 누락 또는 길이 초과     |
| `401` | 로그인 필요                           |

### 3.5 AI Gateway

#### POST `/api/ai/chat/intent`

챗봇 메시지의 의도를 분석한다. Backend가 AI Service `/chat/intent-parse`로 전달한다.

요청:

```json
{
  "message": "오늘 서울 날씨 알려줘",
  "context": {
    "previous_intent": "WEATHER",
    "previous_weather_location_name": "서울",
    "active_country_id": "KOR",
    "selected_country_id": "KOR",
    "selected_issue_id": "issue-id",
    "selected_sub_issue_id": null,
    "current_date": "2026-05-06",
    "current_date_time": "2026-05-06T12:00:00",
    "active_modal_type": "weather",
    "active_panel_type": "issueDetail",
    "visible_issue_list": [
      {
        "index": 1,
        "issue_id": "issue-id",
        "title_ko": "국채 수급 불안",
        "country_id": "KOR"
      }
    ],
    "visible_sub_issue_list": []
  }
}
```

요청 필드:

| 필드                                     | 타입        | 필수 | 설명                                      |
| ---------------------------------------- | ----------- | ---- | ----------------------------------------- |
| `message`                                | string      | Y    | 사용자 메시지. blank면 `AI-400`           |
| `context.previous_intent`                | string/null | N    | 이전 intent                               |
| `context.previous_weather_location_name` | string/null | N    | 이전 날씨 지역명                          |
| `context.active_country_id`              | string/null | N    | 현재 활성 국가 ID                         |
| `context.selected_country_id`            | string/null | N    | 현재 선택 국가 ID                         |
| `context.selected_issue_id`              | string/null | N    | 현재 선택 이슈 ID                         |
| `context.selected_sub_issue_id`          | string/null | N    | 현재 선택 하위 이슈 ID                    |
| `context.current_date`                   | string/null | N    | 화면 기준 날짜. 예: `2026-05-06`          |
| `context.current_date_time`              | string/null | N    | 화면 기준 일시. 예: `2026-05-06T12:00:00` |
| `context.active_modal_type`              | string/null | N    | 현재 열린 정보 모달 타입                  |
| `context.active_panel_type`              | string/null | N    | 현재 열린 패널 타입                       |
| `context.visible_issue_list`             | array       | N    | 화면에 보이는 이슈 목록, 최대 10개        |
| `context.visible_sub_issue_list`         | array       | N    | 화면에 보이는 하위 이슈 목록, 최대 10개   |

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
        "ranking_period": null,
        "country_id": null,
        "issue_id": null,
        "issue_number": null,
        "sub_issue_id": null,
        "sub_issue_number": null
      }
    }
  ],
  "confidence": 0.92,
  "fallback_recommended": false,
  "source": "llm"
}
```

Intent 값:

| 값                     | 설명                                 |
| ---------------------- | ------------------------------------ |
| `GREETING`             | 인사                                 |
| `PERSONAL_ISSUE`       | 개인 관련 이슈                       |
| `WORLD_TOP_ISSUE`      | 세계 주요 이슈                       |
| `WEATHER`              | 날씨 조회                            |
| `ISSUE_QA`             | 현재/지정 이슈에 대한 설명형 Q&A     |
| `WEATHER_QA`           | 날씨/기후에 대한 설명형 Q&A          |
| `GENERAL_QA`           | 안정적인 일반 지식 설명형 Q&A        |
| `COUNTRY_ISSUE_LIST`   | 국가별 이슈 목록 조회                |
| `COUNTRY_ISSUE_DETAIL` | 국가별 특정 이슈 상세 조회           |
| `SUB_ISSUE_LIST`       | 현재/지정 이슈의 하위 이슈 목록 조회 |
| `SUB_ISSUE_DETAIL`     | 현재/지정 하위 이슈 상세 조회        |
| `UNKNOWN`              | 분류 불가                            |

비고:

- `MAP_VIEW`, `GLOBE_VIEW`, `SCREEN_CONTEXT`, `CLOSE_MODAL`, `LOGOUT`, `DISABLE_VOICE_MODE`, `CLEAR_CHAT_MESSAGES` 등 일부 UI 조작 intent는 프론트 deterministic parser가 직접 처리한다.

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

#### POST `/api/ai/chat/weather-qa`

날씨/기후 관련 설명형 질문에 답한다. Backend가 AI Service `/chat/weather-qa`로 전달한다.

요청:

```json
{
  "question": "왜 남극이 북극보다 더 추워?",
  "weather": null,
  "comparisonWeather": null
}
```

요청 필드:

| 필드                | 타입                      | 필수 | 설명                                    |
| ------------------- | ------------------------- | ---- | --------------------------------------- |
| `question`          | string                    | Y    | 사용자 질문. blank면 `AI-400`           |
| `weather`           | WeatherTodayResponse/null | N    | 최근 조회 또는 현재 위치의 날씨 context |
| `comparisonWeather` | WeatherTodayResponse/null | N    | 비교 대상 날씨 context                  |

응답 `data`:

```json
{
  "answerText": "남극은 대륙과 두꺼운 빙상 때문에 평균 고도가 높고...",
  "speechText": "남극은 대륙과 두꺼운 빙상 때문에 북극보다 더 춥습니다.",
  "source": "llm-weather-qa-v1"
}
```

#### POST `/api/ai/chat/general-qa`

서비스 화면 context, 이슈, 날씨와 직접 연결되지 않은 안정적인 일반 설명형 질문에 답한다. Backend가 AI Service `/chat/general-qa`로 전달한다. 실시간 뉴스, 주가/투자, 의료/법률 등 고위험 또는 최신성 질문은 추측하지 않도록 제한한다.

요청:

```json
{
  "question": "지구는 왜 동그란걸까?"
}
```

요청 필드:

| 필드       | 타입   | 필수 | 설명                          |
| ---------- | ------ | ---- | ----------------------------- |
| `question` | string | Y    | 사용자 질문. blank면 `AI-400` |

응답 `data`:

```json
{
  "answerText": "지구가 둥근 주된 이유는 중력 때문입니다...",
  "speechText": "지구가 둥근 주된 이유는 중력 때문입니다.",
  "source": "llm-general-qa-v1"
}
```

### 3.6 Chatbot

#### POST `/api/chatbot/orchestrate`

챗봇 intent 분석 결과에 action 정책을 붙여 반환한다. Backend가 AI Service `/chat/intent-parse`로 전달한 뒤, 위험도/확인 필요 여부를 계산한다.

요청/응답의 기본 구조는 `POST /api/ai/chat/intent`와 유사하며, 응답 `data.actions[].policy`가 추가된다.

응답 `data` 예시:

```json
{
  "actions": [
    {
      "intent": "ISSUE_QA",
      "rawSegment": "이 이슈 배경이 뭐야?",
      "params": {
        "location_name": null,
        "date_text": null,
        "relevance_scope": null,
        "ranking_scope": null,
        "ranking_period": null,
        "country_id": "KOR",
        "issue_id": "issue-id",
        "issue_number": null,
        "sub_issue_id": null,
        "sub_issue_number": null
      },
      "policy": {
        "actionId": "ANSWER_ISSUE_QA",
        "riskLevel": "low",
        "confirmationRequired": false,
        "confirmationMessage": null
      }
    }
  ],
  "confidence": 0.92,
  "fallbackRecommended": false,
  "source": "llm"
}
```

#### POST `/api/chatbot/issues/qa`

현재 선택된 이슈/하위 이슈 또는 요청에 포함된 이슈를 기준으로 grounded answer를 생성한다. 답변은 국가별 이슈 피드, 하위 이슈, 관련 기사 목록을 근거로 구성한다.

요청:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-id",
  "issueTitle": "국채 수급 불안",
  "subIssueId": null,
  "subIssueTitle": null,
  "question": "왜 국채 수급이 불안해?",
  "pipelineRunId": null,
  "asOf": "2026-05-05T23:59:59+09:00"
}
```

요청 필드:

| 필드            | 타입        | 필수 | 설명                                         |
| --------------- | ----------- | ---- | -------------------------------------------- |
| `countryCode`   | string      | Y    | 국가 코드. 예: `KOR`, `USA`, `JPN`           |
| `issueId`       | string/null | N    | 이슈 ID. 있으면 우선 매칭                    |
| `issueTitle`    | string/null | N    | 이슈 제목. ID가 없을 때 매칭에 사용          |
| `subIssueId`    | string/null | N    | 하위 이슈 ID. 있으면 우선 매칭               |
| `subIssueTitle` | string/null | N    | 하위 이슈 제목. ID가 없을 때 매칭에 사용     |
| `question`      | string      | Y    | 사용자 질문                                  |
| `pipelineRunId` | number/null | N    | 특정 pipeline run 기준 조회                  |
| `asOf`          | datetime    | N    | 해당 시각 이하의 최신 pipeline run 기준 조회 |

응답 `data`:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-id",
  "issueTitle": "국채 수급 불안",
  "subIssueId": null,
  "subIssueTitle": null,
  "answer": "국채 수급 불안은 발행 물량 증가와 투자 수요 둔화가 겹친 결과로 볼 수 있습니다...",
  "sources": [
    {
      "id": "article-id",
      "title": "기사 제목",
      "url": "https://example.com/news/1",
      "sourceName": "뉴스 소스",
      "publishedAt": "2026-05-05T12:00:00+09:00"
    }
  ],
  "source": "issue-feed-grounded-v1"
}
```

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

### 4.2 Personas

#### POST `/personas/company-context/draft`

Backend 내부 호출용 기업 페르소나 회사 설명 초안 생성 API. Brave Search로 공개 검색 결과를 수집하고, LLM으로 기업 관점 `companyContext`와 구조화된 `extractedContext`를 생성한다.

요청:

```json
{
  "companyName": "카카오"
}
```

응답:

```json
{
  "companyName": "카카오",
  "suggestedPersonaName": "카카오 관점",
  "companyContext": "카카오는 국내 주요 IT 플랫폼 기업으로...",
  "extractedContext": {
    "industries": ["IT", "플랫폼"],
    "businessModel": ["광고", "콘텐츠"],
    "customers": ["일반 사용자"],
    "sensitiveIssues": ["플랫폼 규제"],
    "businessRisks": ["규제 강화"],
    "opportunities": ["AI 서비스 확대"]
  },
  "sources": [
    {
      "title": "회사 공식 소개",
      "url": "https://example.com",
      "sourceType": "OFFICIAL"
    }
  ],
  "warnings": []
}
```

`sourceType`:

| 값         | 설명                         |
| ---------- | ---------------------------- |
| `OFFICIAL` | 공식 홈페이지/회사 소개      |
| `IR`       | IR, 사업보고서, 공시성 자료  |
| `NEWS`     | 공신력 있는 뉴스/언론 보도   |
| `DOCUMENT` | 일반 소개 문서/프로필        |
| `GENERAL`  | 기타 검색 결과               |

fallback:

- `BRAVE_SEARCH_API_KEY` 미설정, Brave Search 실패, 검색 결과 부족, LLM 실패 시에도 정상 응답을 반환한다.
- 이 경우 `warnings`에 검토 필요 사유가 들어가고 `sources`가 비어 있을 수 있다.

환경변수:

| 이름                                             | 기본값                                                | 설명                  |
| ------------------------------------------------ | ----------------------------------------------------- | --------------------- |
| `BRAVE_SEARCH_API_KEY`                           | empty                                                 | Brave Search API key  |
| `BRAVE_SEARCH_URL`                               | `https://api.search.brave.com/res/v1/web/search`      | Brave Search endpoint |
| `BRAVE_SEARCH_TIMEOUT_SECONDS`                   | `8`                                                   | Brave 호출 timeout    |
| `COMPANY_CONTEXT_DRAFT_MAX_RESULTS`              | `8`                                                   | 초안 생성 후보 수     |
| `OPENAI_COMPANY_CONTEXT_DRAFT_MODEL`             | `OPENAI_EXPLANATION_MODEL` 또는 `OPENAI_MODEL` fallback | 초안 생성 모델        |
| `OPENAI_COMPANY_CONTEXT_DRAFT_MAX_COMPLETION_TOKENS` | `900`                                             | 초안 생성 토큰 한도   |
| `OPENAI_COMPANY_CONTEXT_DRAFT_REASONING_EFFORT`  | `minimal`                                             | 초안 생성 추론 강도   |
| `OPENAI_COMPANY_CONTEXT_DRAFT_TIMEOUT_SECONDS`   | `20`                                                  | LLM 호출 timeout      |

에러:

| 상태  | 설명                      |
| ----- | ------------------------- |
| `422` | `companyName` validation 실패 |

### 4.3 Chat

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

#### POST `/chat/weather-qa`

날씨/기후 관련 설명형 질문에 답한다.

요청:

```json
{
  "question": "여기 왤캐 추워?",
  "weather": {
    "location": {
      "name": "Seoul",
      "country": "South Korea",
      "latitude": 37.6,
      "longitude": 127.0,
      "timezone": "Asia/Seoul"
    },
    "current": {
      "temperature": 3.1,
      "apparentTemperature": -1.2,
      "observedAt": "2026-05-06T12:00"
    }
  },
  "comparisonWeather": null
}
```

응답:

```json
{
  "answerText": "현재 기온보다 체감온도가 낮아 춥게 느껴질 수 있습니다...",
  "speechText": "현재 체감온도가 낮아 더 춥게 느껴질 수 있습니다.",
  "source": "llm-weather-qa-v1"
}
```

에러:

| 상태  | 설명                           |
| ----- | ------------------------------ |
| `422` | `question` 누락 또는 빈 문자열 |
| `503` | LLM 호출 실패, 설정 누락       |

#### POST `/chat/general-qa`

안정적인 일반 지식 설명형 질문에 답한다.

요청:

```json
{
  "question": "지구는 왜 동그란걸까?"
}
```

응답:

```json
{
  "answerText": "지구가 둥근 주된 이유는 중력 때문입니다...",
  "speechText": "지구가 둥근 주된 이유는 중력 때문입니다.",
  "source": "llm-general-qa-v1"
}
```

에러:

| 상태  | 설명                           |
| ----- | ------------------------------ |
| `422` | `question` 누락 또는 빈 문자열 |
| `503` | LLM 호출 실패, 설정 누락       |

### 4.4 Issue / Summary / Personalization

이 절의 `/issues`, `/summaries`, `/personalization`은 AI Service API이다. `/api/countries/{countryCode}/issues`는 Backend API이며, 챗봇의 날짜 지정 국가 이슈 조회와 이슈 Q&A grounding에 사용한다.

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

#### GET `/api/countries/{countryCode}/issues`

국가별 이슈 상세 피드를 반환한다.

S11-1에서는 최신 pipeline run 기준 조회를 우선 구현한다. 달력/시계 기반 과거 조회를 위해 `pipelineRunId`, `asOf` query parameter를 지원한다.

레거시 호환 alias로 `GET /api/v1/countries/{countryCode}/issues`도 동일하게 동작한다. 신규 프론트 호출은 `/api/countries/{countryCode}/issues`를 사용한다.

이 API는 선택된 pipeline run 하나를 깊게 조회하는 상세 API이며, 이슈/서브이슈와 요약에 사용된 기사 목록을 함께 반환한다.

Path:

| 이름          | 타입   | 필수 | 설명                               |
| ------------- | ------ | ---- | ---------------------------------- |
| `countryCode` | string | Y    | 국가 코드. 예: `KOR`, `USA`, `JPN` |

Query:

| 이름            | 타입     | 필수 | 설명                                    |
| --------------- | -------- | ---- | --------------------------------------- |
| `pipelineRunId` | string   | N    | 특정 pipeline run 기준 조회             |
| `asOf`          | datetime | N    | 해당 시각 이하의 최신 pipeline run 조회 |

조회 기준:

| 조건                              | 동작                                           |
| --------------------------------- | ---------------------------------------------- |
| `pipelineRunId` 있음              | 해당 pipeline run 기준 조회                    |
| `pipelineRunId` 없음, `asOf` 있음 | `runAt <= asOf` 중 최신 pipeline run 기준 조회 |
| 둘 다 없음                        | 최신 pipeline run 기준 조회                    |

정렬:

| 대상                      | 정렬/제한                                   |
| ------------------------- | ------------------------------------------- |
| issues                    | `hot_score DESC` 기준 최대 10개             |
| subIssues                 | `hot_score DESC` 기준 조회                  |
| issue summary articles    | `issue_summary_articles` 관계 기준 조회     |
| subIssue summary articles | `issue_summary_articles.issue_id`에 SUB 이슈 id를 넣어 같은 테이블로 조회 |

최신 DDL에서는 메인 이슈와 서브 이슈가 모두 `issues` 테이블에 저장되고, `issue_type`과 `parent_id`로 구분된다. 이슈 요약과 배경지식은 `issues.summary_ko`, `issues.background_ko`에서 분리되어 `issue_summaries.summary_ko`, `issue_summaries.background_ko`에 저장되므로, 이슈 피드는 `issue_summaries.status = 'READY'`인 요약을 조인해서 `summary`, `background`로 내려준다.

응답 `data`:

```json
{
  "countryCode": "KOR",
  "pipelineRun": {
    "id": "pipeline-run-id",
    "runAt": "2026-04-30T14:00:00+09:00"
  },
  "issues": [
    {
      "id": "issue-id",
      "title": "이슈 제목",
      "summary": "이슈 요약",
      "background": "이슈 배경지식",
      "hotScore": 98.5,
      "summaryArticles": [
        {
          "id": "article-id",
          "title": "기사 제목",
          "url": "https://example.com/news/1",
          "sourceName": "뉴스 소스",
          "publishedAt": "2026-04-30T12:00:00+09:00"
        }
      ],
      "subIssues": [
        {
          "id": "sub-issue-id",
          "title": "서브이슈 제목",
          "summary": "서브이슈 요약",
          "background": "서브이슈 배경지식",
          "hotScore": 87.2,
          "summaryArticles": [
            {
              "id": "article-id",
              "title": "기사 제목",
              "url": "https://example.com/news/2",
              "sourceName": "뉴스 소스",
              "publishedAt": "2026-04-30T12:30:00+09:00"
            }
          ]
        }
      ]
    }
  ]
}
```

예외/빈 데이터 정책:

| 상황                                        | 응답                                        |
| ------------------------------------------- | ------------------------------------------- |
| 존재하지 않는 `countryCode`                 | `404 Not Found`                             |
| pipeline run 자체가 없음                    | `200 OK`, `pipelineRun: null`, `issues: []` |
| pipeline run은 있으나 해당 국가 이슈가 없음 | `200 OK`, `issues: []`                      |

존재하지 않는 국가 코드 에러:

```json
{
  "success": false,
  "error": {
    "code": "COUNTRY_NOT_FOUND",
    "message": "존재하지 않는 국가 코드입니다."
  }
}
```

pipeline run이 없는 경우 응답 `data`:

```json
{
  "countryCode": "KOR",
  "pipelineRun": null,
  "issues": []
}
```

#### POST `/api/v1/issues/{issueId}/summary/generate`

특정 이슈의 근거 기사와 키워드를 모아 AI Service에 뉴스 요약을 요청하고, 결과를 `issue_summaries`에 저장한다.

백엔드는 `issues`, `issue_summaries`, `issue_summary_articles`, `articles`, `news_sources`, `issue_topics`를 최신 DDL 기준으로 조회한다. 요약 근거 기사는 `issue_summary_articles`를 우선 사용하고, 없으면 `articles.issue_id` 기준 기사로 fallback한다. 최신 DDL에서 `summary_ko`, `background_ko`는 `issues` 테이블이 아니라 `issue_summaries` 테이블의 컬럼이다.

Path:

| 이름      | 타입         | 필수 | 설명                |
| --------- | ------------ | ---- | ------------------- |
| `issueId` | string(UUID) | Y    | 요약을 생성할 이슈  |

응답 `data`:

```json
{
  "issueId": "issue-id",
  "issueType": "ROOT",
  "summary": "이슈 현재 상황 요약",
  "background": "기본 배경: 이슈가 생긴 큰 환경을 설명합니다.\n발단: 현재 흐름이 시작된 계기를 설명합니다.\n최근 전개: 최근 기사에서 확인된 변화를 설명합니다.",
  "status": "READY",
  "promptVersion": "news-summary-v4",
  "model": "gpt-5-mini",
  "sourceArticleCount": 3,
  "warnings": []
}
```

에러:

| 상황 | 응답 |
| ---- | ---- |
| 존재하지 않는 `issueId` | `404 Not Found`, `ISSUE_NOT_FOUND` |
| 요약 근거 기사가 없음 | `400 Bad Request`, `ISSUE_SUMMARY_SOURCE_NOT_FOUND` |
| AI Service 호출 실패 | `502/503/504`, `AI-*` |

#### GET `/api/v1/countries/{countryCode}/issue-timeline/snapshot`
#### GET `/api/countries/{countryCode}/issue-timeline/snapshot`

국가별 이슈 타임라인 스냅샷을 반환한다.

달력/시계 기반 탐색 화면의 첫 진입과 과거 구간 prefetch에 사용한다. 첫 진입에서는 선택한 anchor 날짜의 하루 전체 run을 조회하고, anchor 이전 최근 N일은 anchor 시간 기준 `±hourRadius` 시간 범위의 run만 조회한다.

과거 경계 prefetch에서는 이미 보고 있는 anchor 날짜를 다시 full load하지 않고, anchor 날짜의 이전 N일만 sparse로 조회할 수 있다.

기사 목록은 포함하지 않는다.

예시:

```http
GET /api/countries/KOR/issue-timeline/snapshot?anchor=2026-04-30T16:00:00+09:00&days=5&hourRadius=4
```

조회 범위:

| 날짜         | coverage | 조회 범위         |
| ------------ | -------- | ----------------- |
| `2026-04-30` | `FULL`   | 당일 전체 run     |
| `2026-04-29` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-28` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-27` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-26` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-25` | `SPARSE` | 12:00 ~ 20:59 run |

Path:

| 이름          | 타입   | 필수 | 설명                               |
| ------------- | ------ | ---- | ---------------------------------- |
| `countryCode` | string | Y    | 국가 코드. 예: `KOR`, `USA`, `JPN` |

Query:

| 이름                | 타입     | 필수 | 기본값 | 설명                                     |
| ------------------- | -------- | ---- | ------ | ---------------------------------------- |
| `anchor`            | datetime | Y    | -      | 기준 시각                                |
| `days`              | number   | N    | 5      | anchor 날짜 이전으로 sparse 조회할 일수  |
| `hourRadius`        | number   | N    | 4      | 과거 날짜에서 anchor 시간 기준 앞뒤 범위 |
| `includeAnchorFull` | boolean  | N    | true   | anchor 날짜의 전체 run 포함 여부         |

응답 `data`:

```json
{
  "countryCode": "KOR",
  "anchor": "2026-04-30T16:00:00+09:00",
  "days": 5,
  "hourRadius": 4,
  "dates": [
    {
      "date": "2026-04-30",
      "coverage": "FULL",
      "runs": [
        {
          "pipelineRunId": "run-id-1",
          "runAt": "2026-04-30T00:00:00+09:00",
          "issues": [
            {
              "id": "issue-id",
              "title": "이슈 제목",
              "summary": "이슈 요약",
              "hotScore": 98.5,
              "subIssues": [
                {
                  "id": "sub-issue-id",
                  "title": "서브이슈 제목",
                  "summary": "서브이슈 요약",
                  "hotScore": 87.2
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "date": "2026-04-29",
      "coverage": "SPARSE",
      "runs": [
        {
          "pipelineRunId": "run-id-2",
          "runAt": "2026-04-29T12:00:00+09:00",
          "issues": []
        }
      ]
    }
  ]
}
```

정렬:

| 대상      | 정렬/제한                       |
| --------- | ------------------------------- |
| dates     | `date DESC`                     |
| runs      | `runAt ASC` 권장                |
| issues    | `hot_score DESC` 기준 최대 10개 |
| subIssues | `hot_score DESC` 기준 조회      |

예외/빈 데이터 정책:

| 상황                            | 응답                           |
| ------------------------------- | ------------------------------ |
| 존재하지 않는 `countryCode`     | `404 Not Found`                |
| 특정 날짜에 pipeline run이 없음 | 해당 date의 `runs: []`         |
| 전체 기간에 pipeline run이 없음 | `200 OK`, 각 date의 `runs: []` |

프론트 요청 전략:

| 상황                        | 동작                                                               |
| --------------------------- | ------------------------------------------------------------------ |
| 첫 진입                     | `includeAnchorFull=true`로 당일 `FULL` + 최근 5일 `SPARSE` 조회    |
| 날짜 변경                   | 캐시에 해당 날짜/run이 있으면 추가 요청 없이 사용                  |
| `SPARSE` 날짜에서 시간 조작 | 해당 날짜 전체 timeline 조회 후 `FULL`로 병합                      |
| 5일 전 경계 접근            | `includeAnchorFull=false`로 해당 날짜의 이전 5일 `SPARSE` prefetch |
| 특정 run 선택               | 상세 피드 API로 기사 포함 데이터 조회                              |

프론트 요청 분기:

| 분기        | 상황                                       | API                                                                                                                                                               |
| ----------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 시작        | 국가 상세 화면 첫 진입                     | `GET /api/countries/{countryCode}/issues`, `GET /api/countries/{countryCode}/issue-timeline/snapshot?includeAnchorFull=true`                                      |
| 날짜 변경   | 달력/시계 조작으로 기준 날짜 또는 run 변경 | 캐시 우선 사용, 필요 시 `GET /api/countries/{countryCode}/issue-timeline` 또는 `GET /api/countries/{countryCode}/issue-timeline/snapshot?includeAnchorFull=false` |
| 사용자 클릭 | 사용자가 나라, 메인 이슈, run을 클릭       | 선택된 기준에 맞춰 `GET /api/countries/{countryCode}/issues?pipelineRunId={pipelineRunId}`                                                                        |

이슈 포커싱 정책:

| 상황                                               | 동작                                                          |
| -------------------------------------------------- | ------------------------------------------------------------- |
| 날짜 또는 시간이 변경되어 기준 pipeline run이 바뀜 | 기존 선택 이슈를 유지하지 않고 새 run의 첫 번째 이슈로 포커싱 |
| 이전에 4번 이슈를 보고 있었음                      | 날짜 변경 후 새 run의 1번 이슈로 포커싱                       |
| 새 run의 `issues`가 비어 있음                      | 선택 이슈를 `null`로 초기화하고 빈 상태 표시                  |
| 사용자가 메인 이슈를 클릭함                        | 클릭한 이슈로 포커싱                                          |
| 사용자가 나라를 클릭함                             | 해당 국가의 현재 기준 run을 조회하고 1번 이슈로 포커싱        |
| 사용자가 서브이슈를 클릭함                         | 서브이슈 상세/포커스 상태에서는 날짜/시간 조작을 비활성화     |

프론트 상태 기준:

```ts
type TimelineInteractionState =
  | "COUNTRY_SELECTED"
  | "MAIN_ISSUE_SELECTED"
  | "SUB_ISSUE_SELECTED";

function onPipelineRunChanged(nextRun: TimelineRun) {
  setSelectedPipelineRunId(nextRun.pipelineRunId);
  setIssues(nextRun.issues);
  setSelectedIssueId(nextRun.issues[0]?.id ?? null);
}
```

첫 진입 요청 예시:

```http
GET /api/countries/KOR/issue-timeline/snapshot?anchor=2026-04-30T16:00:00+09:00&days=5&hourRadius=4&includeAnchorFull=true
```

5일 전 경계 prefetch 요청 예시:

```http
GET /api/countries/KOR/issue-timeline/snapshot?anchor=2026-04-25T16:00:00+09:00&days=5&hourRadius=4&includeAnchorFull=false
```

위 prefetch 요청의 조회 범위:

| 날짜         | coverage | 조회 범위         |
| ------------ | -------- | ----------------- |
| `2026-04-24` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-23` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-22` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-21` | `SPARSE` | 12:00 ~ 20:59 run |
| `2026-04-20` | `SPARSE` | 12:00 ~ 20:59 run |

#### GET `/api/countries/{countryCode}/issue-timeline`

특정 날짜의 국가별 이슈 타임라인 전체 run을 반환한다.

snapshot API에서 `SPARSE`로 받은 과거 날짜에서 사용자가 시간축을 직접 조작할 때 lazy load 용도로 호출한다.

기사 목록은 포함하지 않는다.

요청:

```http
GET /api/countries/KOR/issue-timeline?date=2026-04-29
```

Path:

| 이름          | 타입   | 필수 | 설명                               |
| ------------- | ------ | ---- | ---------------------------------- |
| `countryCode` | string | Y    | 국가 코드. 예: `KOR`, `USA`, `JPN` |

Query:

| 이름   | 타입 | 필수 | 설명                   |
| ------ | ---- | ---- | ---------------------- |
| `date` | date | Y    | 전체 run을 조회할 날짜 |

응답 `data`:

```json
{
  "countryCode": "KOR",
  "date": "2026-04-29",
  "coverage": "FULL",
  "runs": [
    {
      "pipelineRunId": "run-id-1",
      "runAt": "2026-04-29T00:00:00+09:00",
      "issues": []
    },
    {
      "pipelineRunId": "run-id-2",
      "runAt": "2026-04-29T01:00:00+09:00",
      "issues": []
    }
  ]
}
```

프론트 캐시 정책:

| 날짜 상태                     | 동작                                          |
| ----------------------------- | --------------------------------------------- |
| `SPARSE` 날짜에서 날짜만 이동 | snapshot 캐시 사용                            |
| `SPARSE` 날짜에서 시간 조작   | 해당 날짜 전체 timeline 조회 후 `FULL`로 병합 |
| `FULL` 날짜 재방문            | 추가 요청 없이 캐시 사용                      |

#### POST `/summaries`

개발용 단순 이슈 요약 stub이다.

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

#### POST `/summaries/news`

뉴스 기사와 이슈 메타데이터를 기반으로 한국어 이슈 요약을 생성한다. Backend `POST /api/v1/issues/{issueId}/summary/generate`가 내부 호출한다.

요청:

```json
{
  "issue_id": "issue-id",
  "issue_type": "ROOT",
  "title": "반도체 수출 호조와 성장 전망",
  "keywords": ["반도체", "수출", "AI 메모리"],
  "country_code": "KOR",
  "country_name": "대한민국",
  "article_count": 2,
  "hot_score": 98.7,
  "articles": [
    {
      "id": "article-id",
      "title": "반도체 호황에 4월 한국 수출 급증 전망",
      "content": "기사 원문 또는 한국어 번역 본문",
      "url": "https://example.com/news/1",
      "source_name": "뉴스 소스",
      "published_at": "2026-04-30T12:00:00+09:00",
      "language": "en",
      "category": "economy"
    }
  ]
}
```

응답:

```json
{
  "issue_id": "issue-id",
  "issue_type": "ROOT",
  "summary_ko": "이슈 현재 상황 요약",
  "background_ko": "기본 배경: 이슈가 생긴 큰 환경을 설명합니다.\n발단: 현재 흐름이 시작된 계기를 설명합니다.\n최근 전개: 최근 기사에서 확인된 변화를 설명합니다.",
  "prompt_version": "news-summary-v4",
  "model": "gpt-5-mini",
  "used_article_ids": ["article-id"],
  "warnings": []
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

### 4.5 Generate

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
