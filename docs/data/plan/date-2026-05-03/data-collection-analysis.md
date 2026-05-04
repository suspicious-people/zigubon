# 데이터 수집 현황 분석 및 DB 저장 전략

작성일: 2026-05-03
분석 대상: `apps/ai-service/app/collection/sources/` 4개 파일 + `docs/erd.sql`

---

## 1. 각 국가별 수집 방식 및 컬럼 현황

### 🇯🇵 일본 (`japan.py`) — Playwright 크롤링

| 컬럼 | 값 예시 | 수집 위치 |
|------|--------|----------|
| `title` | `岩手県山林火災　大槌町が鎮圧宣言` | 카테고리 페이지 링크 텍스트 |
| `content` | `本文 전체 (평균 1290자)` | 기사 페이지 `<article>` 태그, 다중 페이지 자동 수집 (최대 8229자) |
| `url` | `https://news.yahoo.co.jp/articles/xxx` | 카테고리 페이지 href |
| `category` | `국내`, `경제`, `IT`, `스포츠` ... (8개) | 야후재팬 카테고리 (한국어로 하드코딩) |
| `published_at` | `2026-05-02 04:47:39+00:00` | 기사 페이지 `<time>` 태그 텍스트 파싱 (`5/3(日) 8:10` 형식) — `datetime` 속성은 `"datetime"` 리터럴이라 사용 불가 |
| `collected_at` | `2026-05-02 13:47:40+00:00` | 배치 시작 시각 |
| `source_name` | `日テレNEWS NNN`, `共同通信` | 카테고리 페이지 언론사 span |
| `country` | `일본` | 하드코딩 |
| `country_code` | `jp` | 하드코딩 |
| `lang` | `ja` | 하드코딩 |
| `content_len` | `893` | `len(content)` 자동 계산 |
| `clean_text` | `""` | 전처리 단계에서 채워짐 |

**수집 건수:** 약 400건/회 (8카테고리 × 50건)
**소요 시간:** 약 15~20분

---

### 🇸🇦 아랍 (`arab.py`) — GNews API

| 컬럼 | 값 예시 | 수집 위치 |
|------|--------|----------|
| `title` | `السعودية تعلن عن خطة اقتصادية...` | `item["title"]` |
| `content` | `~260자 (API 제공 분량)` | `item["content"]` |
| `url` | `https://...` | `item["url"]` |
| `category` | `general`, `nation`, `business`, `world` (영어) | GNews topic 파라미터 |
| `published_at` | `"2026-05-03T10:00:00Z"` (문자열) | `item["publishedAt"]` |
| `collected_at` | `2026-05-03 10:00:00+00:00` | 배치 시작 시각 |
| `source_name` | `Al Arabiya`, `Saudi Gazette` | `item["source"]["name"]` |
| `country` | `아랍` | 하드코딩 |
| `country_code` | `sa` | 하드코딩 (사우디아라비아 ISO 코드) |
| `lang` | `ar` | 하드코딩 |

**수집 건수:** 최대 400건/회 (4카테고리 × 100건)
**소요 시간:** 수초 (API 호출)

---

### 🇰🇷 한국 (`korea.py`) — Playwright 크롤링 (네이버 뉴스)

| 컬럼 | 값 예시 | 수집 위치 |
|------|--------|----------|
| `title` | `트럼프 관세 협상 진전...` | `#title_area span` |
| `content` | `본문 전체` | `#newsct_article` (byline/광고 제거) |
| `url` | `https://n.news.naver.com/...` | 섹션 페이지 링크 |
| `category` | `정치`, `경제`, `사회`, `생활/문화`, `IT/과학` | 네이버 섹션명 |
| `published_at` | `2026-05-03 10:00:00+00:00` | **⚠️ 항상 collected_at (수집 시각)** |
| `collected_at` | `2026-05-03 10:00:00+00:00` | 배치 시작 시각 |
| `source_name` | `네이버뉴스` | **⚠️ 항상 "네이버뉴스" (고정값)** |
| `country` | `한국` | 하드코딩 |
| `country_code` | `kr` | 하드코딩 |
| `lang` | `ko` | 하드코딩 |

**수집 건수:** 약 150건/회 (5섹션 × 30건)
**소요 시간:** 약 5분

---

### 🇺🇸 미국 (`usa.py`) — NYT Article Search API

| 컬럼 | 값 예시 | 수집 위치 |
|------|--------|----------|
| `title` | `Trump Announces New Tariff Plan` | `d["headline"]["main"]` |
| `content` | `~1~2문장 요약` | `d["abstract"]` or `d["lead_paragraph"]` |
| `url` | `https://www.nytimes.com/...` | `d["web_url"]` |
| `category` | `Politics`, `Business`, `Technology` ... (6개, 영어) | NYT desk 이름 |
| `published_at` | `"2026-05-03T10:00:00+0000"` (문자열) | `d["pub_date"]` |
| `collected_at` | `2026-05-03 10:00:00+00:00` | 배치 시작 시각 |
| `source_name` | `New York Times` | 하드코딩 |
| `country` | `미국` | 하드코딩 |
| `country_code` | `us` | 하드코딩 |
| `lang` | `en` | 하드코딩 |

**수집 건수:** 최대 180건/회 (6섹션 × 3페이지 × 10건)
**소요 시간:** 약 12분 (API rate limit 12초 간격)

---

## 2. 수집 품질 피드백

### ✅ 수정 완료

**[일본] `published_at`이 항상 `collected_at`과 동일** → 수정됨
- 원인: Yahoo Japan `<time datetime="datetime">` 리터럴 속성값을 그대로 반환 → `_parse_date("datetime")` 실패 → fallback
- 추가 함정: `"datetime"` 문자열이 truthy라 카테고리 페이지 날짜(`row["published_at"]`)도 덮어쓰임
- 수정: `datetime` 속성값 유효성 검증 후 `<time>` 태그 텍스트에서 `5/3(日) 8:10` 패턴 직접 파싱

**[전체] `content_len`이 항상 0** → 수정됨
- 원인: Pydantic v2 `@field_validator`는 기본값 필드에 실행되지 않음
- 수정: `@model_validator(mode="after")`로 교체 — 4개국 전체 적용

---

### 🔴 반드시 고쳐야 할 문제

**[한국] `published_at`이 항상 `collected_at`과 동일**
- 현재: `published_at=collected_at` (기사 발행일이 아닌 수집 시각)
- 문제: 시간순 정렬, 이슈 최초 감지 시각(`first_detected_at`) 계산이 전부 틀어짐
- 수정 방법: 네이버 뉴스 상세 페이지에 `<span class="media_end_head_info_datestamp_time">` 태그로 발행일이 있음

**[미국] `published_at` 문자열 형식이 Pydantic 파싱 실패 가능**
- `"2026-05-03T10:00:00+0000"` 형식은 `+0000`이 표준이 아님 (`+00:00`이어야 함)
- Pydantic이 파싱 못하면 에러 발생 또는 잘못된 값 저장
- 수정: `datetime.fromisoformat(pub_date.replace("+0000", "+00:00"))` 변환 추가

### 🟡 개선하면 좋은 것

**[한국] `source_name`이 항상 `"네이버뉴스"`**
- 네이버 뉴스 상세 페이지에 실제 언론사명이 있음 (`.media_end_head_top_logo_img[alt]` 등)
- `news_sources` 테이블에 매핑할 때 의미 없는 값이 들어감
- 수정 방법: 상세 페이지에서 언론사명 추출 추가

**[아랍] `content` 길이 기업용 플랜 확인 필요**
- 무료 플랜 기준 ~260자로 잘림
- 기업용 플랜 사용 예정 — 실제 응답 content 길이 확인 후 충분하면 현행 유지, 짧으면 GNews URL 기반 Playwright 크롤링 전환 검토 (S6-8)

**[미국] `content`가 abstract(1~2문장)만**
- NYT API는 전체 본문을 제공하지 않음 (유료 구독 필요)
- 클러스터링 입력(`clean_text`)이 매우 짧아 군집 품질 저하 가능
- 대안: `abstract + lead_paragraph` 둘 다 합쳐서 조금이라도 늘리기

**[아랍/일본] `category`가 각각 다른 언어/체계**
- 일본: `국내`, `경제`, `IT` (한국어)
- 아랍: `general`, `nation`, `business` (영어)
- 한국: `정치`, `경제`, `사회` (한국어)
- 미국: `Politics`, `Business`, `Technology` (영어)
- DB `articles.category`는 자유 문자열이라 저장은 되지만, 나중에 카테고리 필터 UI 만들 때 정규화 필요

### 🟢 굳이 안 바꿔도 되는 것

**`content_len`, `clean_text`**
- DB에 저장하지 않는 중간 처리용 필드 — 현재 방식 유지

**일본 `source_name`**
- 이미 실제 언론사명(`日テレNEWS NNN`, `共同通信` 등)이 정상 수집됨

---

## 3. ERD 기준 DB 저장 전략

### Article 모델 → `articles` 테이블 매핑

| Article 모델 필드 | DB `articles` 컬럼 | 비고 |
|------------------|-------------------|------|
| `title` | `original_title` | 직접 |
| `content` | `original_content` | 직접 |
| `url` | `url` | 직접 (UNIQUE 제약) |
| `category` | `category` | 직접 |
| `lang` | `original_language` | 직접 |
| `published_at` | `published_at` | 직접 |
| `collected_at` | `collected_at` | 직접 |
| `source_name` | `source_id` | `news_sources` 테이블에서 name으로 id 조회/삽입 필요 |
| `country_code` | → `article_countries` 테이블 | `countries.iso2`로 조회 후 매핑 |
| `content_len` | 없음 | DB 저장 불필요 |
| `clean_text` | 없음 | DB 저장 불필요 |
| — | `processing_status` | `'RAW'`로 고정 |
| — | `thumbnail_url` | 현재 미수집 (나중에 추가 가능) |
| — | `embedding` | 임베딩 단계에서 채워짐 |
| — | `issue_id`, `sub_issue_id` | 클러스터링 단계에서 채워짐 |

### 수집 시점 DB 저장 순서

```
1. news_sources UPSERT
   → source_name + country_code 기반으로 조회
   → 없으면 INSERT (name, domain 추정, home_country_id, language_code, ingest_type)

2. articles INSERT (ON CONFLICT (url) DO NOTHING)
   → source_id 연결
   → processing_status = 'RAW'

3. article_countries INSERT
   → countries 테이블에서 iso2=country_code로 country_id 조회
   → role = 'PRIMARY'
```

### `news_sources` 테이블 초기 데이터 (시드)

각 수집기마다 `source_name`이 다르게 들어오므로, DB에 미리 넣거나 동적으로 upsert 필요:

| 국가 | source_name 예시 | ingest_type |
|------|----------------|-------------|
| 일본 | `共同通信`, `日テレNEWS NNN` 등 다수 | `CRAWLING` |
| 아랍 | `Al Arabiya`, `Saudi Gazette` 등 | `API` |
| 한국 | `조선일보`, `한겨레` 등 (현재 미수집) | `CRAWLING` |
| 미국 | `New York Times` | `API` |

→ 일본/아랍처럼 source가 다양한 경우 **동적 upsert**가 현실적

### `countries` 테이블 필요 항목

현재 수집하는 4개국 최소 시드 데이터:

| iso2 | iso3 | name_ko | name_en |
|------|------|---------|---------|
| `kr` | `KOR` | 한국 | South Korea |
| `jp` | `JPN` | 일본 | Japan |
| `sa` | `SAU` | 사우디아라비아 | Saudi Arabia |
| `us` | `USA` | 미국 | United States |

---

## 4. DB 스키마 수정 필요 여부

**수정 불필요** — 현재 ERD로 충분히 저장 가능.

다만 아래 두 가지는 운영 전에 확인:

1. **`articles.category` 컬럼 길이** `VARCHAR(100)` — 현재 값들(`생활/문화`, `Technology`)은 모두 수용 가능, 문제 없음

2. **`article_countries.role`** — 수집 시점에는 `'PRIMARY'`만 사용. `'AFFECTED'`, `'MENTIONED'`는 AI 분석 후 채우는 방향으로 가면 됨

---

## 5. 우선순위 정리

| 순위 | 작업 | 이유 |
|------|------|------|
| 1 | 한국 `published_at` 실제 날짜 파싱 | 이슈 감지 시각 계산에 필수 |
| 2 | 미국 `published_at` 문자열 변환 | Pydantic 파싱 오류 방지 |
| 3 | 한국 실제 언론사명 수집 | `news_sources` 테이블 의미있는 데이터 |
| 4 | DB 저장 로직 구현 (collector → articles INSERT) | 파이프라인 연결 |
| 5 | 미국 content 개선 (abstract + lead_paragraph) | 클러스터링 품질 |
