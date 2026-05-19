# API 명세서

작성 기준: 2026-05-18 현재 코드

## 1. 서비스 구성

| 구분 | 기본 주소 | 설명 |
| --- | --- | --- |
| Frontend BFF | `http://localhost:3000/api/bff` | Next.js Route Handler. 브라우저에서 호출하는 1차 API 계층 |
| Backend API | `http://localhost:8080/api` | Spring Boot. 인증, 날씨, 페르소나, 이슈 피드, 챗봇, AI Gateway |
| AI Service | `http://localhost:8000` | FastAPI. LLM/TTS/임베딩/요약/개인화/검색 기반 내부 서비스 |

## 2. 공통 규칙

### 2.1 Backend 공통 응답

Backend API는 대부분 `ApiResponse<T>` 래퍼를 사용한다.

성공:

```json
{
  "success": true,
  "data": {}
}
```

실패:

```json
{
  "success": false,
  "error": {
    "code": "HTTP-400",
    "message": "에러 메시지"
  }
}
```

예외:

- `POST /api/ai/chat/speech`는 오디오 바이너리를 직접 반환한다.
- `GET /api/auth/social/{provider}/start`는 OAuth 엔드포인트로 redirect한다.

### 2.2 인증

- Spring Security 설정은 URL 단위로는 `permitAll`이지만, 인증이 필요한 API는 컨트롤러 내부에서 JWT access token을 직접 파싱한다.
- access token 전달 방식:
  - `Authorization: Bearer {accessToken}`
  - 또는 access token HttpOnly cookie
- refresh token은 `POST /api/auth/refresh`, `POST /api/auth/logout`에서 cookie로 읽는다.
- signup pending token은 회원가입 완료 전 임시 세션이다. `/api/auth/me`, `/api/personas` 등 member 전용 API에서는 거부된다.

### 2.3 AI 추적 헤더

Backend가 AI Service로 프록시하거나 내부 호출할 때 아래 헤더를 전달한다.

| 헤더 | 필수 | 설명 |
| --- | --- | --- |
| `x-request-id` | N | 요청 식별자. 없으면 Backend Gateway에서 생성 |
| `x-chatbot-trace-id` | N | 챗봇/AI 추적 식별자. 없으면 request id 또는 내부 기본값 사용 |
| `x-user-id` | N | AI 내부 호출용 사용자 ID. Backend는 JWT가 있으면 principal userId를 전달 |
| `x-ai-request-type` | N | AI Service 로그 분류용 요청 타입 |

## 3. Backend API

### 3.1 Auth

#### GET `/api/auth/social/{provider}/start`

소셜 로그인 또는 계정 연결 플로우를 시작한다.

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `provider` | string | Y | `google`, `kakao`, `naver` |

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `mode` | string | N | `link`이면 소셜 계정 연결 모드 cookie 설정 |

응답:

| 상태 | 설명 |
| --- | --- |
| `3xx` | `/api/oauth2/authorization/{provider}`로 redirect |
| `404` | 지원하지 않는 provider |

#### GET `/api/auth/users/{userId}/summary`

사용자 소셜 요약 정보를 조회한다.

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `userId` | UUID | Y | 사용자 ID |

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `provider` | string | N | 소셜 provider 필터 |

응답 `data`:

```json
{
  "userRole": "MEMBER",
  "providerEmail": "user@example.com",
  "providerNickname": "사용자"
}
```

#### POST `/api/auth/social/link/confirm`

signup pending 상태의 소셜 계정을 기존 사용자에게 연결한다. 성공 시 member access/refresh cookie를 재발급한다.

요청:

```json
{
  "sourceUserId": "00000000-0000-0000-0000-000000000000",
  "sourceProvider": "google",
  "targetUserId": "11111111-1111-1111-1111-111111111111"
}
```

응답 `data`:

```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "userRole": "MEMBER",
  "linkedProvider": "google"
}
```

#### POST `/api/auth/social/signup/complete`

소셜 신규 가입을 완료한다. 성공 시 member access/refresh cookie를 발급하고 기본 페르소나를 생성한다.

요청:

```json
{
  "linkedProvider": "google",
  "onboarding": {
    "perspectiveType": "PERSON",
    "personaName": "내 관점",
    "userProfile": {
      "careerStatus": "EMPLOYED",
      "explanationLevel": "GENERAL"
    },
    "jobCategories": {
      "roles": [{ "code": "ROLE_TECH", "label": "기술 / 개발" }],
      "industries": []
    },
    "interestTopics": [{ "code": "INTEREST_AI", "label": "AI" }],
    "assetTopics": [],
    "companyProfile": null
  }
}
```

기업 관점 요청 시:

```json
{
  "linkedProvider": "google",
  "onboarding": {
    "perspectiveType": "COMPANY",
    "personaName": "HL만도 관점",
    "userProfile": {
      "careerStatus": null,
      "explanationLevel": "GENERAL"
    },
    "jobCategories": null,
    "interestTopics": [],
    "assetTopics": [],
    "companyProfile": {
      "companyName": "HL만도",
      "companyContext": "HL만도는 자동차 부품과 모빌리티 기술을 다루며...",
      "keywords": {
        "industries": [],
        "businessModels": [],
        "customers": [],
        "sensitiveIssues": [],
        "risks": [],
        "opportunities": []
      }
    }
  }
}
```

응답 `data`: `SocialLinkConfirmResponse`

#### POST `/api/auth/signup/company-context/draft`

회원가입 완료 전 signup pending 세션에서 기업명 기반 회사 설명 초안을 생성한다. 내부적으로 AI Service의 Brave Search 기반 초안 API를 호출하며 저장하지 않는다.

인증: signup pending access token 필요

요청:

```json
{
  "companyName": "HL만도"
}
```

응답 `data`: `CompanyContextDraftResponse`

#### POST `/api/auth/refresh`

refresh token cookie로 member session을 갱신한다.

응답 `data`:

```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "email": "",
  "roles": ["MEMBER"]
}
```

#### POST `/api/auth/logout`

refresh token을 폐기하고 인증 cookie를 삭제한다.

응답 `data`: `null`

#### GET `/api/auth/me`

현재 로그인 사용자를 조회한다.

인증: member access token 필요

응답 `data`:

```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "email": "",
  "roles": ["MEMBER"]
}
```

#### GET `/api/auth/me/social-accounts`

현재 사용자의 연결된 소셜 계정 목록을 조회한다.

인증: member access token 필요

응답 `data`:

```json
[
  {
    "provider": "google",
    "linked": true,
    "providerNickname": "사용자"
  }
]
```

#### DELETE `/api/auth/me/social-accounts/{provider}`

현재 사용자 계정에서 소셜 provider 연결을 해제한다.

인증: member access token 필요

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `provider` | string | Y | `google`, `kakao`, `naver` |

응답 `data`: `null`

#### GET `/api/auth/me/onboarding`

현재 사용자의 온보딩/기본 관점 정보를 조회한다.

인증: member access token 필요

응답 `data`: `OnboardingResponse`

#### POST `/api/auth/me/onboarding`

현재 사용자의 온보딩/기본 관점 정보를 저장 또는 갱신한다.

인증: member access token 필요

요청: `SignupOnboardingRequest`

응답 `data`: `OnboardingResponse`

### 3.2 Weather

#### GET `/api/weather/search`

검색어로 날씨 위치 후보를 조회한다.

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `query` | string | Y | 도시/국가/장소 검색어 |

응답 `data`:

```json
[
  {
    "name": "Seoul",
    "country": "South Korea",
    "latitude": 37.5665,
    "longitude": 126.978,
    "timezone": "Asia/Seoul"
  }
]
```

#### GET `/api/weather/resolve`

검색어 또는 alias를 단일 위치로 해석한다.

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `query` | string | Y | 도시/국가/장소 검색어 |

응답 `data`: `WeatherLocationResponse`

#### GET `/api/weather/today`

오늘 날씨를 조회한다.

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `city` | string | N | 도시명. 있으면 좌표보다 우선 |
| `latitude` | number | city 없으면 Y | 위도 |
| `longitude` | number | city 없으면 Y | 경도 |
| `searchQuery` | string | N | alias 등록용 원 검색어 |
| `locationName` | string | N | 표시 위치명 |
| `country` | string | N | 표시 국가명 |
| `timezone` | string | N | IANA timezone |

응답 `data`:

```json
{
  "location": {
    "name": "Seoul",
    "country": "South Korea",
    "latitude": 37.5665,
    "longitude": 126.978,
    "timezone": "Asia/Seoul"
  },
  "current": {
    "temperature": 22.1,
    "apparentTemperature": 21.8,
    "observedAt": "2026-05-18T10:00:00+09:00"
  },
  "temperature": {
    "max": 25.0,
    "min": 16.0
  },
  "weather": {
    "code": 1,
    "key": "mainly_clear",
    "label": "대체로 맑음",
    "icon": "partly-cloudy"
  },
  "precipitationProbability": 20.0,
  "humidity": 55.0,
  "precipitation": 0.0,
  "uvIndex": 4.0,
  "visibility": 10000.0,
  "windSpeed": 2.4,
  "sunTimes": {
    "sunrise": "2026-05-18T05:19:00+09:00",
    "sunset": "2026-05-18T19:35:00+09:00"
  },
  "hourlyForecast": []
}
```

#### GET `/api/weather/forecast`

기간 날씨 예보를 조회한다.

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `city` | string | N | 도시명. 있으면 좌표보다 우선 |
| `latitude` | number | city 없으면 Y | 위도 |
| `longitude` | number | city 없으면 Y | 경도 |
| `startDate` | date | N | 시작일, `YYYY-MM-DD` |
| `endDate` | date | N | 종료일, `YYYY-MM-DD` |
| `searchQuery` | string | N | alias 등록용 원 검색어 |
| `locationName` | string | N | 표시 위치명 |
| `country` | string | N | 표시 국가명 |
| `timezone` | string | N | IANA timezone |

응답 `data`:

```json
{
  "location": {},
  "current": {},
  "dailyForecast": [
    {
      "date": "2026-05-18",
      "temperature": { "max": 25.0, "min": 16.0 },
      "weather": {},
      "precipitationProbability": 20.0,
      "sunTimes": {}
    }
  ],
  "hourlyForecast": []
}
```

#### GET `/api/weather/speech-summary`

오늘 날씨를 조회한 뒤 AI Service로 짧은 음성 안내 문장을 생성한다. AI 실패 시 기본 문장으로 fallback한다.

Query: `/api/weather/today`와 동일

응답 `data`:

```json
{
  "speechText": "서울은 오늘 대체로 맑고 활동하기 좋은 날씨예요."
}
```

### 3.3 Personas

#### GET `/api/personas`

현재 사용자의 페르소나 목록을 조회한다.

인증: member access token 필요

응답 `data`: `PersonaResponse[]`

#### POST `/api/personas`

페르소나를 생성한다.

인증: member access token 필요

요청:

```json
{
  "name": "내 관점",
  "perspectiveType": "PERSON",
  "explanationLevel": "GENERAL",
  "personProfile": {
    "ageGroup": "AGE_30S",
    "careerStatus": "EMPLOYED"
  },
  "companyProfile": null,
  "jobCategories": {
    "roles": [{ "code": "ROLE_TECH", "label": "기술 / 개발" }],
    "industries": []
  },
  "interestTopics": [],
  "assetTopics": []
}
```

기업 관점의 `companyProfile`:

```json
{
  "companyContext": "회사의 사업 영역과 리스크 설명",
  "keywords": {
    "industries": [],
    "businessModels": [],
    "customers": [],
    "sensitiveIssues": [],
    "risks": [],
    "opportunities": []
  }
}
```

응답 `data`: `PersonaResponse`

#### POST `/api/personas/company-context/draft`

로그인 사용자용 기업 설명 초안을 생성한다. 저장하지 않는다.

인증: member access token 필요

요청:

```json
{
  "companyName": "HL만도"
}
```

응답 `data`: `CompanyContextDraftResponse`

#### GET `/api/personas/{personaId}`

페르소나 단건을 조회한다.

인증: member access token 필요

응답 `data`: `PersonaResponse`

#### PATCH `/api/personas/{personaId}`

페르소나를 수정한다.

인증: member access token 필요

요청: `PersonaRequest`

응답 `data`: `PersonaResponse`

#### DELETE `/api/personas/{personaId}`

페르소나를 삭제 또는 비활성화한다.

인증: member access token 필요

응답 `data`: `null`

#### PATCH `/api/personas/{personaId}/default`

해당 페르소나를 기본 페르소나로 지정한다.

인증: member access token 필요

응답 `data`: `PersonaResponse`

`PersonaResponse`:

```json
{
  "id": "persona-uuid",
  "userId": "user-uuid",
  "name": "내 관점",
  "perspectiveType": "PERSON",
  "explanationLevel": "GENERAL",
  "isDefault": true,
  "isActive": true,
  "personProfile": {
    "ageGroup": "AGE_30S",
    "careerStatus": "EMPLOYED"
  },
  "companyProfile": {
    "companyContext": "회사 설명",
    "contextHash": "hash",
    "keywords": {
      "industries": [],
      "businessModels": [],
      "customers": [],
      "sensitiveIssues": [],
      "risks": [],
      "opportunities": []
    }
  },
  "jobCategories": {
    "roles": [],
    "industries": []
  },
  "interestTopics": [],
  "assetTopics": []
}
```

### 3.4 Countries / Issues / Pipeline Runs

#### GET `/api/countries`

활성 국가 목록을 조회한다.

응답 `data`:

```json
[
  {
    "countryCode": "KOR",
    "iso2": "KR",
    "name": "대한민국",
    "nameEn": "South Korea"
  }
]
```

#### GET `/api/countries/{countryCode}/issues`

국가별 이슈 피드를 조회한다.

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `countryCode` | string | Y | ISO3 국가 코드 |

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `pipelineRunId` | long | N | 특정 파이프라인 실행 ID |
| `asOf` | datetime | N | 기준 시각, ISO offset datetime |

응답 `data`:

```json
{
  "countryCode": "KOR",
  "pipelineRun": {
    "id": "123",
    "runAt": "2026-05-18T16:00:00+09:00"
  },
  "issues": [
    {
      "id": "issue-uuid",
      "title": "이슈 제목",
      "summary": "요약",
      "background": "배경",
      "firstDetectedAt": "2026-05-18T10:00:00+09:00",
      "lastDetectedAt": "2026-05-18T16:00:00+09:00",
      "summaryStatus": {
        "status": "READY",
        "displayMessage": "요약 표시",
        "fallbackType": "NORMAL",
        "failureReason": null,
        "failureMessage": null,
        "sourceArticleCount": 10,
        "usedArticleCount": 5
      },
      "hotScore": 0.87,
      "relatedCountries": [],
      "summaryArticles": [],
      "subIssues": []
    }
  ]
}
```

#### GET `/api/pipeline-runs/timeline`

파이프라인 실행 타임라인을 조회한다.

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `from` | datetime | N | 시작 시각 |
| `to` | datetime | N | 종료 시각 |

응답 `data`:

```json
{
  "runs": [
    {
      "id": "123",
      "runAt": "2026-05-18T16:00:00+09:00"
    }
  ]
}
```

#### POST `/api/issues/{issueId}/detail/ensure`

이슈 상세 화면에 필요한 AI 콘텐츠를 보장한다. 요약, 관련 국가, 개인화 요약, 섹션 상태를 함께 반환한다.

인증: 선택. 개인화 요약은 로그인 사용자가 있을 때 생성된다.

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `issueId` | UUID | Y | 이슈 ID |

요청:

```json
{
  "countryCode": "KOR",
  "personaId": "persona-uuid"
}
```

응답 `data`:

```json
{
  "issueId": "issue-uuid",
  "summary": {
    "issueId": "issue-uuid",
    "issueType": "ROOT",
    "summary": "요약",
    "background": "배경",
    "status": "READY",
    "promptVersion": "news-summary-v1",
    "model": "gemini",
    "fallbackType": "NORMAL",
    "sourceArticleCount": 10,
    "usedArticleCount": 5
  },
  "relatedCountries": [],
  "personalizedSummary": {
    "issueId": "issue-uuid",
    "content": "사용자 관점 개인화 설명",
    "promptVersion": "personalized-impact-v2",
    "cached": false
  },
  "sections": [
    {
      "section": "summary",
      "status": "READY",
      "reason": null
    }
  ]
}
```

#### POST `/api/issues/{issueId}/summary/generate`

이슈 요약을 즉시 생성 또는 재사용한다.

인증: 선택

응답 `data`: `IssueSummaryGenerationResponse`

#### POST `/api/issues/{issueId}/personalized-summary/generate`

로그인 사용자의 페르소나 기준으로 개인화 이슈 요약을 생성 또는 조회한다.

인증: member access token 필요

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `personaId` | UUID/string | N | 사용할 페르소나 ID. 없으면 기본 페르소나 |

응답 `data`:

```json
{
  "issueId": "issue-uuid",
  "content": "나에게 중요한 이유",
  "promptVersion": "personalized-impact-v2",
  "cached": false
}
```

#### POST `/api/issues/{issueId}/related-countries/generate`

이슈 관련 국가와 영향 설명을 생성 또는 조회한다.

인증: 선택

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `countryCode` | string | N | 대표/기준 국가 코드 |

응답 `data`: `IssueCountryResponse[]`

#### GET `/api/issues/personalized-recommendations`

로그인 사용자에게 개인화 이슈 추천을 제공한다.

인증: member access token 필요

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `limit` | integer | N | 최대 추천 개수 |
| `personaId` | UUID/string | N | 사용할 페르소나 ID. 없으면 기본 페르소나 |

응답 `data`:

```json
{
  "generatedAt": "2026-05-18T16:00:00+09:00",
  "persona": {
    "id": "persona-uuid",
    "name": "내 관점",
    "perspectiveType": "PERSON",
    "isDefault": true
  },
  "issues": [
    {
      "issueId": "issue-uuid",
      "pipelineRunId": "123",
      "issueTitle": "이슈 제목",
      "issueSummary": "요약",
      "countryCode": "KOR",
      "countryName": "대한민국",
      "category": "TECH",
      "recommendationReason": "관심 주제와 관련",
      "relevanceScore": 0.91,
      "importanceScore": 0.78
    }
  ]
}
```

### 3.5 Backend AI Gateway

#### GET `/api/ai/tts/voices`

사용 가능한 TTS 음성 옵션과 현재 사용자의 선택 음성을 조회한다.

인증: 선택. 로그인 사용자는 저장된 선호 음성을 포함한다.

응답 `data`:

```json
{
  "voices": [
    {
      "voiceKey": "warm_fairy",
      "displayNameKo": "따뜻한 요정",
      "descriptionKo": "부드럽고 따뜻한 안내 음성",
      "defaultVoice": true
    }
  ],
  "selectedVoiceKey": "warm_fairy"
}
```

#### POST `/api/ai/tts/voice-preference`

현재 사용자의 TTS 선호 음성을 저장한다.

인증: member access token 필요

요청:

```json
{
  "voiceKey": "warm_fairy"
}
```

응답 `data`: `TtsVoiceSettingsResponse`

#### POST `/api/ai/chat/intent`

챗봇 메시지를 의도로 분석한다. Backend가 AI Service `POST /chat/intent-parse`로 프록시한다.

요청:

```json
{
  "message": "한국 이슈 보여줘",
  "context": {
    "previous_intent": null,
    "previous_weather_location_name": null,
    "active_country_id": "KOR",
    "selected_country_id": "KOR",
    "selected_issue_id": null,
    "selected_sub_issue_id": null,
    "current_date": "2026-05-18",
    "current_date_time": "2026-05-18T12:00:00+09:00",
    "active_modal_type": null,
    "active_panel_type": null,
    "visible_issue_list": [
      {
        "index": 1,
        "issue_id": "issue-uuid",
        "title_ko": "이슈 제목",
        "country_id": "KOR"
      }
    ],
    "visible_sub_issue_list": []
  }
}
```

응답 `data`:

```json
{
  "actions": [
    {
      "intent": "COUNTRY_ISSUE_LIST",
      "raw_segment": "한국 이슈 보여줘",
      "params": {
        "location_name": null,
        "date_text": null,
        "relevance_scope": null,
        "country_id": "KOR",
        "issue_id": null,
        "issue_number": null,
        "sub_issue_id": null,
        "sub_issue_number": null
      }
    }
  ],
  "confidence": 0.9,
  "fallback_recommended": false,
  "source": "llm"
}
```

지원 의도:

| intent |
| --- |
| `GREETING` |
| `THANKS` |
| `CLOSE_CHATBOT_PANEL` |
| `MINIMIZE_CHATBOT_PANEL` |
| `ENABLE_VOICE_MODE` |
| `DISABLE_VOICE_MODE` |
| `ENABLE_SPEECH_ANSWER` |
| `DISABLE_SPEECH_ANSWER` |
| `REQUEST_MICROPHONE_PERMISSION` |
| `REQUEST_NOTIFICATION_PERMISSION` |
| `PERSONAL_ISSUE` |
| `WEATHER` |
| `ISSUE_QA` |
| `WEATHER_QA` |
| `GENERAL_QA` |
| `COUNTRY_ISSUE_LIST` |
| `COUNTRY_ISSUE_DETAIL` |
| `SUB_ISSUE_LIST` |
| `SUB_ISSUE_DETAIL` |
| `RESET_GLOBE_VIEW` |
| `CURRENT_TIME_VIEW` |
| `UNKNOWN` |

#### POST `/api/ai/chat/speech`

텍스트를 음성으로 변환한다. Backend가 AI Service `POST /chat/speech`로 프록시한다.

요청:

```json
{
  "input": "안녕하세요. 지구본입니다.",
  "voice": "warm_fairy",
  "instructions": "차분하게 읽어줘"
}
```

응답:

| 상태 | Content-Type | 설명 |
| --- | --- | --- |
| `200` | `audio/*` | 음성 바이너리 |
| `503` | `application/json` | TTS provider 오류 |

#### POST `/api/ai/chat/weather-qa`

날씨 데이터 기반 질문에 답한다.

요청:

```json
{
  "question": "오늘 우산 필요해?",
  "weather": {
    "location": {},
    "current": {},
    "temperature": {},
    "weather": {},
    "precipitationProbability": 20,
    "humidity": 55,
    "precipitation": 0,
    "uvIndex": 4,
    "visibility": 10000,
    "windSpeed": 2.4,
    "sunTimes": {},
    "hourlyForecast": []
  },
  "comparisonWeather": null
}
```

응답 `data`:

```json
{
  "answerText": "오늘은 강수 확률이 낮아 우산 필요성은 크지 않아 보여요.",
  "speechText": "오늘은 우산이 꼭 필요해 보이진 않아요.",
  "source": "llm"
}
```

#### POST `/api/ai/chat/general-qa`

일반 질문에 답한다.

요청:

```json
{
  "question": "이 서비스는 무엇을 해?"
}
```

응답 `data`:

```json
{
  "answerText": "질문에 대한 답변",
  "speechText": "짧은 음성용 답변",
  "source": "llm"
}
```

#### POST `/api/ai/articles/{articleId}/title-translation/request`

기사 제목 번역 작업을 요청한다. Backend가 AI Service `POST /articles/{article_id}/title-translation/request`로 프록시한다.

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `articleId` | UUID | Y | 기사 ID |

응답 `data`:

```json
{
  "article_id": "article-uuid",
  "previous_status": "PENDING",
  "next_status": "PROCESSING",
  "job_created": true,
  "duplicate_prevented": false,
  "retryable": false
}
```

### 3.6 Chatbot

#### POST `/api/chatbot/orchestrate`

챗봇 메시지 의도 분석 결과에 Backend action policy를 붙여 반환한다.

요청: `AiChatIntentRequest`

응답 `data`:

```json
{
  "actions": [
    {
      "intent": "WEATHER",
      "rawSegment": "서울 날씨",
      "params": {
        "location_name": "서울"
      },
      "policy": {
        "actionId": "weather.search",
        "riskLevel": "LOW",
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

이슈와 관련 기사/검색 컨텍스트를 기반으로 질문에 답한다.

요청:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-uuid",
  "issueTitle": "이슈 제목",
  "subIssueId": null,
  "subIssueTitle": null,
  "targetCountryCode": "USA",
  "targetCountryName": "미국",
  "question": "미국 관점에서는 어떤 영향이 있어?",
  "pipelineRunId": 123,
  "asOf": "2026-05-18T16:00:00+09:00"
}
```

응답 `data`:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-uuid",
  "issueTitle": "이슈 제목",
  "subIssueId": null,
  "subIssueTitle": null,
  "answer": "답변",
  "sources": [],
  "relatedVideos": [],
  "source": "issue-grounded-qa"
}
```

#### POST `/api/chatbot/issues/related-videos`

이슈 관련 YouTube 영상을 찾는다.

요청: `ChatbotIssueQaRequest`

응답 `data`:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-uuid",
  "issueTitle": "이슈 제목",
  "subIssueId": null,
  "subIssueTitle": null,
  "relatedVideos": [
    {
      "videoId": "abc123",
      "title": "영상 제목",
      "channelTitle": "채널",
      "description": "설명",
      "publishedAt": "2026-05-18T00:00:00Z",
      "thumbnailUrl": "https://...",
      "url": "https://www.youtube.com/watch?v=abc123",
      "embedUrl": "https://www.youtube.com/embed/abc123",
      "relevanceScore": 0.91,
      "reason": "이슈와 직접 관련"
    }
  ],
  "source": "youtube-llm-filter-v1"
}
```

### 3.7 Admin

#### POST `/api/admin/onboarding-embeddings/backfill`

온보딩 프로필 임베딩을 백필한다.

인증: ADMIN access token 필요

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `limit` | integer | N | 처리 개수 제한 |

응답 `data`: `OnboardingEmbeddingBackfillResult`

## 4. AI Service API

AI Service API는 Backend 내부 호출용이다. 기본적으로 `ApiResponse` 래퍼 없이 FastAPI response model을 직접 반환한다.

공통 오류:

| 상태 | 설명 |
| --- | --- |
| `400` | 잘못된 요청 또는 지원하지 않는 모델 |
| `404` | 대상 리소스 없음 |
| `422` | Pydantic validation 실패 |
| `503` | LLM/TTS/임베딩/검색 provider 오류 |

### 4.1 Personas

#### POST `/personas/company-context/draft`

기업명을 기반으로 공개 검색 결과와 LLM을 사용해 회사 설명 초안을 만든다.

요청:

```json
{
  "companyName": "HL만도",
  "keywordCatalog": [
    {
      "category": "industries",
      "code": "INDUSTRY_AUTO_PARTS",
      "label": "자동차 부품"
    }
  ]
}
```

응답:

```json
{
  "companyName": "HL만도",
  "suggestedPersonaName": "HL만도 관점",
  "companyContext": "회사 설명 초안",
  "extractedContext": {
    "industries": ["자동차 부품"],
    "businessModel": ["B2B 제조"],
    "customers": ["완성차 제조사"],
    "sensitiveIssues": ["품질", "안전"],
    "businessRisks": ["공급망 리스크"],
    "opportunities": ["자율주행 부품 수요"]
  },
  "sources": [
    {
      "title": "출처 제목",
      "url": "https://example.com",
      "sourceType": "official"
    }
  ],
  "warnings": []
}
```

### 4.2 Chat

#### POST `/chat/intent-parse`

챗봇 메시지를 의도로 분석한다.

요청/응답: Backend `POST /api/ai/chat/intent`의 payload와 동일. 단, 응답은 `ApiResponse` 없이 `IntentParseResult`를 바로 반환한다.

#### POST `/chat/speech`

텍스트를 음성으로 변환한다.

요청:

```json
{
  "input": "안녕하세요.",
  "provider": "openai",
  "model": "gpt-4o-mini-tts",
  "voice": "warm_fairy",
  "response_format": "mp3",
  "instructions": "친절하고 차분하게"
}
```

응답: `audio/*` 바이너리

#### POST `/chat/weather-speech-summary`

날씨 데이터를 짧은 음성 안내 문장으로 요약한다.

요청:

```json
{
  "weather": {
    "location": {
      "name": "Seoul",
      "country": "South Korea",
      "latitude": 37.5665,
      "longitude": 126.978,
      "timezone": "Asia/Seoul"
    },
    "current": {
      "temperature": 22.1,
      "apparentTemperature": 21.8,
      "observedAt": "2026-05-18T10:00:00+09:00"
    },
    "temperature": {
      "max": 25.0,
      "min": 16.0
    },
    "weather": {
      "code": 1,
      "key": "mainly_clear",
      "label": "대체로 맑음",
      "icon": "partly-cloudy"
    },
    "precipitationProbability": 20,
    "humidity": 55,
    "precipitation": 0,
    "uvIndex": 4,
    "visibility": 10000,
    "windSpeed": 2.4,
    "sunTimes": {
      "sunrise": "2026-05-18T05:19:00+09:00",
      "sunset": "2026-05-18T19:35:00+09:00"
    },
    "hourlyForecast": []
  }
}
```

응답:

```json
{
  "speechText": "서울은 오늘 대체로 맑고 활동하기 좋아요."
}
```

#### POST `/chat/weather-qa`

날씨 데이터 기반 질문에 답한다.

요청/응답: Backend `POST /api/ai/chat/weather-qa`와 동일. 단, `ApiResponse` 래퍼 없음.

#### POST `/chat/general-qa`

일반 질문에 답한다.

요청/응답: Backend `POST /api/ai/chat/general-qa`와 동일. 단, `ApiResponse` 래퍼 없음.

#### POST `/chat/issue-related-videos`

이슈 관련 YouTube 영상을 검색하고 LLM으로 필터링한다.

요청:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-uuid",
  "issueTitle": "이슈 제목",
  "issueSummary": "요약",
  "issueBackground": "배경",
  "question": "관련 영상 보여줘",
  "sources": [
    {
      "title": "기사 제목",
      "url": "https://example.com",
      "sourceName": "언론사",
      "publishedAt": "2026-05-18T00:00:00+09:00"
    }
  ]
}
```

응답:

```json
{
  "videos": [],
  "source": "youtube-llm-filter-v1",
  "query": "검색어"
}
```

#### POST `/chat/issue-country-perspective`

특정 국가 관점에서 이슈를 설명한다. Brave Search와 LLM을 사용한다.

요청:

```json
{
  "countryCode": "KOR",
  "issueId": "issue-uuid",
  "issueTitle": "이슈 제목",
  "issueSummary": "요약",
  "issueBackground": "배경",
  "targetCountry": {
    "code": "USA",
    "name": "미국"
  },
  "question": "미국 관점에서는?",
  "sources": []
}
```

응답:

```json
{
  "answerText": "국가 관점 답변",
  "speechText": "짧은 음성용 답변",
  "sources": [
    {
      "title": "출처 제목",
      "url": "https://example.com",
      "sourceName": "source",
      "publishedAt": "2026-05-18",
      "description": "근거 설명"
    }
  ],
  "source": "brave-search-country-perspective-v1",
  "query": "검색어"
}
```

### 4.3 Embeddings

#### POST `/embeddings/text`

텍스트 임베딩을 생성한다.

요청:

```json
{
  "text": "임베딩할 텍스트",
  "embedding_model": "Qwen/Qwen3-Embedding-0.6B",
  "embedding_version": "user-onboarding-v1"
}
```

제약:

| 필드 | 제약 |
| --- | --- |
| `text` | 1~6000자 |
| `embedding_model` | 현재 서버 모델명과 일치해야 함 |

응답:

```json
{
  "embedding": [0.01, 0.02],
  "model": "Qwen/Qwen3-Embedding-0.6B",
  "dimension": 1024
}
```

### 4.4 Articles

#### POST `/articles/{article_id}/title-translation/request`

기사 제목 번역 작업을 요청한다. 이미 처리 중이면 중복 생성을 방지한다.

Path:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `article_id` | string | Y | 기사 ID |

응답:

```json
{
  "article_id": "article-uuid",
  "previous_status": "PENDING",
  "next_status": "PROCESSING",
  "job_created": true,
  "duplicate_prevented": false,
  "retryable": false
}
```

### 4.5 Issues / Personalization

#### GET `/issues`

클러스터링 결과 기반 이슈 목록을 반환한다.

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

#### POST `/issues/personalized-summary`

이슈와 사용자/페르소나 정보를 바탕으로 개인화 요약을 생성한다.

요청:

```json
{
  "issue": {
    "issue_id": "issue-uuid",
    "issue_type": "ROOT",
    "title_ko": "이슈 제목",
    "summary_ko": "요약",
    "background_ko": "배경"
  },
  "user_profile": {
    "career_status": { "code": "EMPLOYED", "label": "재직 중" },
    "explanation_level": "GENERAL",
    "roles": [],
    "industries": [],
    "interest_topics": [],
    "asset_topics": []
  },
  "persona": {
    "persona_id": "persona-uuid",
    "name": "내 관점",
    "perspective_type": "PERSON",
    "explanation_level": "GENERAL",
    "person_profile": null,
    "company_profile": null
  },
  "generation": {
    "language": "ko",
    "prompt_version": "personalized-impact-v2",
    "max_chars": 320
  }
}
```

응답:

```json
{
  "content": "개인화 요약",
  "prompt_version": "personalized-impact-v2",
  "model": "gemini",
  "source": "llm",
  "warnings": []
}
```

#### POST `/issues/country-impact-selection`

후보 국가 중 이슈 영향 국가를 선별하고 설명한다.

요청:

```json
{
  "issue_title": "이슈 제목",
  "summary": "요약",
  "background": "배경",
  "representative_country": {
    "code": "KOR",
    "name": "대한민국",
    "hint": "대표 국가"
  },
  "articles": [
    {
      "id": "article-uuid",
      "title": "기사 제목",
      "source_name": "언론사",
      "published_at": "2026-05-18T00:00:00+09:00"
    }
  ],
  "candidate_countries": [
    {
      "code": "USA",
      "name": "미국",
      "hint": "후보"
    }
  ]
}
```

응답:

```json
{
  "countries": [
    {
      "country_code": "USA",
      "country_name": "미국",
      "role": "IMPACTED",
      "score": 0.86,
      "evidence_type": "ARTICLE",
      "description": "영향 설명",
      "supporting_article_ids": ["article-uuid"]
    }
  ],
  "prompt_version": "issue-country-impact-selection-v1",
  "model": "gemini",
  "source": "llm",
  "warnings": []
}
```

#### POST `/issues/country-impact`

특정 국가에 대한 이슈 영향 설명을 생성한다.

요청:

```json
{
  "issue_title": "이슈 제목",
  "country": {
    "code": "USA",
    "name": "미국"
  },
  "role": "IMPACTED",
  "evidence_type": "ARTICLE",
  "articles": []
}
```

응답:

```json
{
  "description": "영향 설명",
  "prompt_version": "issue-country-impact-v1",
  "model": "gemini",
  "source": "llm",
  "warnings": []
}
```

#### POST `/personalization`

관심사와 이슈 ID 목록으로 간단 추천 점수를 계산한다.

요청:

```json
{
  "user_id": "user-uuid",
  "interests": ["AI", "반도체"],
  "issue_ids": ["issue-1", "issue-2"]
}
```

응답:

```json
{
  "user_id": "user-uuid",
  "recommendations": [
    {
      "issue_id": "issue-1",
      "score": 0.8
    }
  ]
}
```

### 4.6 Summaries

#### POST `/summaries`

레거시 단건 요약 API다.

요청:

```json
{
  "issue_id": "issue-uuid",
  "language": "ko"
}
```

응답:

```json
{
  "issue_id": "issue-uuid",
  "summary": "요약"
}
```

#### POST `/summaries/news`

뉴스 기사 목록과 이슈 메타데이터로 이슈 요약/배경을 생성한다.

요청:

```json
{
  "issue_id": "issue-uuid",
  "issue_type": "ROOT",
  "title": "이슈 제목",
  "keywords": ["키워드"],
  "country_code": "KOR",
  "country_name": "대한민국",
  "article_count": 10,
  "hot_score": 0.87,
  "articles": [
    {
      "id": "article-uuid",
      "title": "기사 제목",
      "content": "본문",
      "url": "https://example.com",
      "source_name": "언론사",
      "published_at": "2026-05-18T00:00:00+09:00",
      "language": "ko",
      "category": "POLITICS",
      "cluster_score": 0.9,
      "vector_similarity": 0.8
    }
  ]
}
```

응답:

```json
{
  "issue_id": "issue-uuid",
  "issue_type": "ROOT",
  "summary_ko": "요약",
  "background_ko": "배경",
  "prompt_version": "news-summary-v1",
  "model": "gemini",
  "fallback_type": "NORMAL",
  "used_article_ids": ["article-uuid"],
  "warnings": []
}
```

### 4.7 Generate

#### POST `/generate`

개발용 stub API다.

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

BFF는 대부분 Backend로 프록시한다. `proxyToBackend`는 요청의 `Authorization`, `Cookie`, `Content-Type`, `Accept`, `x-request-id`, `x-chatbot-trace-id` 헤더를 전달하고, upstream `set-cookie`도 브라우저 응답에 보존한다.

### 5.1 Backend 구현이 확인된 BFF

| Method | BFF | Backend |
| --- | --- | --- |
| GET | `/api/bff/auth/social/{provider}/start` | `/api/auth/social/{provider}/start` |
| GET | `/api/bff/auth/users/{userId}/summary` | `/api/auth/users/{userId}/summary` |
| POST | `/api/bff/auth/social/link/confirm` | `/api/auth/social/link/confirm` |
| POST | `/api/bff/auth/social/signup/complete` | `/api/auth/social/signup/complete` |
| POST | `/api/bff/auth/signup/company-context/draft` | `/api/auth/signup/company-context/draft` |
| POST | `/api/bff/auth/refresh` | `/api/auth/refresh` |
| POST | `/api/bff/auth/logout` | `/api/auth/logout` |
| GET | `/api/bff/auth/me` | `/api/auth/me` |
| GET | `/api/bff/auth/me/social-accounts` | `/api/auth/me/social-accounts` |
| DELETE | `/api/bff/auth/me/social-accounts/{provider}` | `/api/auth/me/social-accounts/{provider}` |
| GET | `/api/bff/auth/me/onboarding` | `/api/auth/me/onboarding` |
| POST | `/api/bff/auth/me/onboarding` | `/api/auth/me/onboarding` |
| GET | `/api/bff/weather/search` | `/api/weather/search` |
| GET | `/api/bff/weather/resolve` | `/api/weather/resolve` |
| GET | `/api/bff/weather/today` | `/api/weather/today` |
| GET | `/api/bff/weather/forecast` | `/api/weather/forecast` |
| GET | `/api/bff/weather/speech-summary` | `/api/weather/speech-summary` |
| GET | `/api/bff/personas` | `/api/personas` |
| POST | `/api/bff/personas` | `/api/personas` |
| POST | `/api/bff/personas/company-context/draft` | `/api/personas/company-context/draft` |
| PATCH | `/api/bff/personas/{personaId}` | `/api/personas/{personaId}` |
| DELETE | `/api/bff/personas/{personaId}` | `/api/personas/{personaId}` |
| PATCH | `/api/bff/personas/{personaId}/default` | `/api/personas/{personaId}/default` |
| GET | `/api/bff/countries` | `/api/countries` |
| GET | `/api/bff/country/{countryCode}/issues` | `/api/countries/{countryCode}/issues` |
| GET | `/api/bff/pipeline-runs/timeline` | `/api/pipeline-runs/timeline` |
| POST | `/api/bff/issues/{issueId}/detail/ensure` | `/api/issues/{issueId}/detail/ensure` |
| POST | `/api/bff/issues/{issueId}/summary/generate` | `/api/issues/{issueId}/summary/generate` |
| POST | `/api/bff/issues/{issueId}/personalized-summary/generate` | `/api/issues/{issueId}/personalized-summary/generate` |
| POST | `/api/bff/issues/{issueId}/related-countries/generate` | `/api/issues/{issueId}/related-countries/generate` |
| GET | `/api/bff/issues/personalized-recommendations` | `/api/issues/personalized-recommendations` |
| POST | `/api/bff/chat/intent` | `/api/ai/chat/intent` |
| POST | `/api/bff/chat/speech` | `/api/ai/chat/speech` |
| POST | `/api/bff/articles/{articleId}/title-translation/request` | `/api/ai/articles/{articleId}/title-translation/request` |

### 5.2 Frontend 자체 구현 BFF

#### GET `/api/bff/place-search`

Google Places API로 장소를 검색한다. Backend를 거치지 않는다.

Query:

| 이름 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `query` | string | Y | 검색어 |

환경변수:

| 이름 | 설명 |
| --- | --- |
| `GOOGLE_MAPS_API_KEY` | Google Places API key |

응답:

```json
{
  "predictions": [
    {
      "placeId": "place-id",
      "description": "Seoul, South Korea",
      "mainText": "Seoul",
      "secondaryText": "South Korea"
    }
  ]
}
```

### 5.3 BFF 라우트는 있으나 현재 Backend 구현이 확인되지 않은 항목

현재 코드 기준 해당 항목은 없다.

아래 레거시 BFF Route Handler는 Backend 구현이 확인되지 않고 프론트엔드에서도 사용되지 않아 제거했다.

| Method | 삭제된 BFF | 기존 프록시 대상 |
| --- | --- | --- |
| GET | `/api/bff/admin/overview` | `/api/admin/overview` |
| GET | `/api/bff/article` | `/api/articles` |
| GET | `/api/bff/globe` | `/api/globe` |
| GET | `/api/bff/issue` | `/api/issues` |
| GET | `/api/bff/issue/{issueId}` | `/api/issues/{issueId}` |
| GET | `/api/bff/country/{countryCode}` | `/api/countries/{countryCode}` |
| GET | `/api/bff/personalization` | `/api/personalization` |
| POST | `/api/bff/personalization` | `/api/personalization` |

## 6. 주요 에러 코드

Backend `ErrorCode` 기준 주요 코드:

| 코드 | HTTP | 설명 |
| --- | --- | --- |
| `HTTP-400` | 400 | 잘못된 요청 |
| `HTTP-401` | 401 | 인증 필요 또는 토큰 문제 |
| `HTTP-403` | 403 | 권한 부족 |
| `HTTP-404` | 404 | 리소스 없음 |
| `HTTP-409` | 409 | 상태 충돌 |
| `HTTP-500` | 500 | 서버 내부 오류 |
| `AI-001` | 502/503 계열 | AI Service 호출 실패 |

AI 콘텐츠 상태:

| status | 설명 |
| --- | --- |
| `READY` | 콘텐츠 준비 완료 |
| `PENDING` | 생성 대기 |
| `PROCESSING` | 생성 중 |
| `FAILED` | 생성 실패 |
| `SKIPPED` | 생성 생략 또는 fallback 표시 |

## 7. 현재 코드 기준 엔드포인트 요약

### Backend

| Method | Path |
| --- | --- |
| GET | `/api/auth/social/{provider}/start` |
| GET | `/api/auth/users/{userId}/summary` |
| POST | `/api/auth/social/link/confirm` |
| POST | `/api/auth/social/signup/complete` |
| POST | `/api/auth/signup/company-context/draft` |
| POST | `/api/auth/refresh` |
| POST | `/api/auth/logout` |
| GET | `/api/auth/me` |
| GET | `/api/auth/me/social-accounts` |
| DELETE | `/api/auth/me/social-accounts/{provider}` |
| GET | `/api/auth/me/onboarding` |
| POST | `/api/auth/me/onboarding` |
| GET | `/api/weather/search` |
| GET | `/api/weather/resolve` |
| GET | `/api/weather/today` |
| GET | `/api/weather/forecast` |
| GET | `/api/weather/speech-summary` |
| GET | `/api/personas` |
| POST | `/api/personas` |
| POST | `/api/personas/company-context/draft` |
| GET | `/api/personas/{personaId}` |
| PATCH | `/api/personas/{personaId}` |
| DELETE | `/api/personas/{personaId}` |
| PATCH | `/api/personas/{personaId}/default` |
| GET | `/api/countries` |
| GET | `/api/countries/{countryCode}/issues` |
| GET | `/api/pipeline-runs/timeline` |
| POST | `/api/issues/{issueId}/detail/ensure` |
| POST | `/api/issues/{issueId}/summary/generate` |
| POST | `/api/issues/{issueId}/personalized-summary/generate` |
| POST | `/api/issues/{issueId}/related-countries/generate` |
| GET | `/api/issues/personalized-recommendations` |
| GET | `/api/ai/tts/voices` |
| POST | `/api/ai/tts/voice-preference` |
| POST | `/api/ai/chat/intent` |
| POST | `/api/ai/chat/speech` |
| POST | `/api/ai/chat/weather-qa` |
| POST | `/api/ai/chat/general-qa` |
| POST | `/api/ai/articles/{articleId}/title-translation/request` |
| POST | `/api/chatbot/orchestrate` |
| POST | `/api/chatbot/issues/qa` |
| POST | `/api/chatbot/issues/related-videos` |
| POST | `/api/admin/onboarding-embeddings/backfill` |

### AI Service

| Method | Path |
| --- | --- |
| POST | `/personas/company-context/draft` |
| POST | `/chat/intent-parse` |
| POST | `/chat/speech` |
| POST | `/chat/weather-speech-summary` |
| POST | `/chat/weather-qa` |
| POST | `/chat/general-qa` |
| POST | `/chat/issue-related-videos` |
| POST | `/chat/issue-country-perspective` |
| POST | `/embeddings/text` |
| POST | `/articles/{article_id}/title-translation/request` |
| GET | `/issues` |
| POST | `/issues/personalized-summary` |
| POST | `/issues/country-impact-selection` |
| POST | `/issues/country-impact` |
| POST | `/personalization` |
| POST | `/summaries` |
| POST | `/summaries/news` |
| POST | `/generate` |
