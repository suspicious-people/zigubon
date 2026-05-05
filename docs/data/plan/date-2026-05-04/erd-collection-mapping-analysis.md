# ERD 분석 및 수집 데이터 매핑 계획

작성일: 2026-05-04

---

## 1. ERD 전체 테이블 역할 요약

### 사용자 도메인
| 테이블 | 역할 |
|---|---|
| `users` | 서비스 계정 (OAuth 로그인 기반) |
| `user_social_accounts` | Google / Kakao / Naver 소셜 로그인 연결 |
| `user_profiles` | 나이대 / 커리어 상태 등 개인화 프로필 |
| `user_job_categories` | 사용자가 선택한 직업·산업군 매핑 |
| `user_interest_topics` | 사용자 관심 토픽 매핑 |
| `user_asset_topics` | 사용자 보유/관심 자산 토픽 매핑 |
| `job_categories` | 직무·산업군 마스터 (대분류-소분류 계층) |
| `topics` | 관심사·자산·이슈 토픽 마스터 |

→ AI 파이프라인 직접 관련 없음. Gemini 개인화 분석([4] 나에게 미치는 영향) 생성 시 참조.

### 뉴스·이슈 도메인 (핵심)
| 테이블 | 역할 |
|---|---|
| `countries` | 국가 마스터 (iso2, iso3, name_ko 등) |
| `news_sources` | 언론사·출처 마스터 |
| `pipeline_runs` | 배치 실행 이력 (1시간 단위) |
| `articles` | 수집된 기사 원문·번역·임베딩 |
| `article_countries` | 기사-국가 관련도 매핑 |
| `article_topics` | 기사-토픽 관련도 매핑 |
| `issues` | 1차(ROOT) / 2차(SUB) 클러스터링 결과 이슈 |
| `issue_summaries` | Gemini가 생성한 이슈 요약·배경 (클릭 시 생성) |
| `issue_summary_articles` | 이슈 요약 생성에 사용된 기사 근거 목록 |
| `issue_topics` | 이슈-토픽 관련도 매핑 |

### 런타임 캐시
| 테이블 | 역할 |
|---|---|
| `weather_location_aliases` | 날씨 조회 지역명 캐시 |
| `tts_audio_caches` | TTS 생성 오디오 파일 캐시 |

---

## 2. 수집 데이터(Article 모델) → ERD 컬럼 매핑

현재 AI 서비스의 `Article` Pydantic 모델 필드:

```
title, content, url, category, published_at, collected_at,
source_name, country, country_code, lang, content_len, clean_text
```

### 2-1. `articles` 테이블 매핑

| Article 필드 | articles 컬럼 | 비고 |
|---|---|---|
| `title` | `original_title` | 원문 제목 그대로 저장 |
| `content` | `original_content` | 원문 본문 그대로 저장 |
| `url` | `url` | UNIQUE 제약 → 중복 수집 방지에 활용 |
| `category` | `category` | 수집 시스템 기준 카테고리 (예: 경제, 스포츠) |
| `published_at` | `published_at` | TIMESTAMPTZ, UTC로 저장 |
| `collected_at` | `collected_at` | TIMESTAMPTZ, UTC로 저장 |
| `lang` | `original_language` | ISO 639-1 (ko, ja, en, ar) |
| `source_name` | → `source_id` (FK) | `news_sources.name`으로 조회 후 ID 매핑 (아래 참고) |
| `country_code` | → `article_countries` | countries 테이블 조회 후 매핑 (아래 참고) |
| `clean_text` | 해당 없음 | AI 서비스 내부 전처리용, DB 저장 불필요 |
| `content_len` | 해당 없음 | AI 서비스 내부 계산값, DB 저장 불필요 |
| _(수집 시 없음)_ | `external_id` | URL 경로에서 추출 가능 (아래 참고) |
| _(수집 시 없음)_ | `translated_title_ko` | 번역 단계에서 채움 |
| _(수집 시 없음)_ | `translated_content_ko` | 번역 단계에서 채움 |
| _(수집 시 없음)_ | `thumbnail_url` | 현재 미수집. 추후 수집 가능 |
| _(수집 시 없음)_ | `embedding` | 임베딩 단계에서 채움 |
| _(수집 시 없음)_ | `issue_id` | 클러스터링 단계에서 채움 |
| _(수집 시 없음)_ | `cluster_score` | 클러스터링 단계에서 채움 |
| _(수집 시 없음)_ | `processing_status` | 수집 시 `'RAW'`로 초기화 |

### 2-2. `news_sources` 테이블 매핑

`articles.source_id`는 NOT NULL FK이므로, 기사 저장 전에 `news_sources`가 반드시 존재해야 함.

| Article 필드 | news_sources 컬럼 | 비고 |
|---|---|---|
| `source_name` | `name` | 예: "朝日新聞", "한겨레" |
| `lang` | `language_code` | ko / ja / en / ar |
| `country_code` | `home_country_id` | countries.iso2로 조회 후 ID 매핑 |
| _(고정값)_ | `ingest_type` | 한국/일본: `'CRAWLING'`, 미국/아랍: `'API'` |
| _(URL에서 추출)_ | `domain` | UNIQUE 제약. URL에서 도메인 파싱 (예: `news.naver.com`, `yahoo.co.jp`) |

**처리 방식**: 수집 시 `source_name` + `domain` 기준으로 UPSERT.
처음 등장하는 언론사면 INSERT, 이미 있으면 기존 ID 재사용.

### 2-3. `article_countries` 테이블 매핑

| Article 필드 | article_countries 컬럼 | 비고 |
|---|---|---|
| `url` → `articles.id` | `article_id` | 기사 저장 후 생성된 UUID |
| `country_code` → `countries.iso2` | `country_id` | countries 테이블 조회 후 ID |
| _(고정값)_ | `role` | 수집 시점에는 `'PRIMARY'`로 저장 |
| _(고정값)_ | `score` | 수집 시점에는 `1.0`으로 저장 (명확한 출처 국가) |

**설명**: 수집 단계에서는 기사 출처 국가 = 1개 확정이므로 `PRIMARY`로 저장.
이후 AI가 기사 본문을 분석해 `AFFECTED`, `MENTIONED` 국가를 추가할 수 있음.

### 2-4. `external_id` 처리 방안

현재 크롤러는 `external_id`를 별도로 추출하지 않음.
URL 구조에서 충분히 파싱 가능:

| 수집 출처 | URL 예시 | external_id 추출 방법 |
|---|---|---|
| 야후재팬 | `https://news.yahoo.co.jp/articles/17deb8cd...` | URL 마지막 path segment |
| 네이버뉴스 | `https://n.news.naver.com/mnews/article/001/0015...` | `article/{oid}/{aid}` 부분 |
| NYT API | API 응답에 `_id` 필드 존재 | API 응답 필드 직접 사용 |
| GNews API | API 응답 URL 기반 | URL 해시 또는 API 제공 ID |

`(source_id, external_id)` 조합에 UNIQUE 제약이 있으므로, 이를 활용하면 `url` UNIQUE 외에 추가적인 중복 방지 레이어가 생김.

---

## 3. 저장 순서 (의존관계)

```
수집 시작
    │
    ▼
[1] countries 조회
    └─ iso2(country_code)로 country_id 확보
       (마스터 데이터이므로 사전 시드 필요, 수집 시 INSERT 아님)
    │
    ▼
[2] pipeline_runs INSERT
    └─ 배치 시작 시 run_at = 배치 정시각으로 1건 INSERT
       → pipeline_run_id 확보
    │
    ▼
[3] news_sources UPSERT
    └─ (name, domain) 기준
       존재하면 id 반환, 없으면 INSERT 후 id 반환
       → source_id 확보
    │
    ▼
[4] articles INSERT
    └─ url UNIQUE → 이미 있으면 SKIP (중복 수집 방지)
       processing_status = 'RAW'
       source_id, pipeline_run_id 등 FK 세팅
       → article_id(UUID) 확보
    │
    ▼
[5] article_countries INSERT
    └─ article_id + country_id(countries 조회) + role='PRIMARY'
    │
    ▼
수집 단계 완료 (processing_status = 'RAW')
```

---

## 4. 파이프라인 단계별 `processing_status` 변화

```
RAW          ← 수집 직후 (현재 단계)
    │
    ▼
TRANSLATED   ← 번역 완료 (translated_title_ko, translated_content_ko 채움)
    │
    ▼
CLUSTERED    ← 임베딩 + 클러스터링 완료
             (embedding 채움, issue_id 연결, cluster_score 채움)
    │
    ▼
SUMMARIZED   ← 사용자 클릭 시 Gemini 요약 생성 완료
             (issue_summaries 레코드 READY 상태로 전환)

    ※ FAILED: 어느 단계에서든 예외 발생 시
```

---

## 5. issues / issue_summaries 생성 시점

| 테이블 | 생성 시점 | 생성 주체 |
|---|---|---|
| `issues` (ROOT, depth=1) | 클러스터링 배치 완료 시 | AI 서비스 (BERTopic) |
| `issues` (SUB, depth=2) | 클러스터링 배치 완료 시 | AI 서비스 (BERTopic, hierarchical) |
| `issue_summaries` | 사용자가 이슈 클릭 시 (온디맨드) | AI 서비스 (Gemini API) |
| `issue_summary_articles` | issue_summaries 생성과 동시 | AI 서비스 |

**issues 테이블 주요 컬럼 처리:**

| 컬럼 | 값 | 비고 |
|---|---|---|
| `issue_type` | `'ROOT'` or `'SUB'` | 1차/2차 클러스터링 결과 |
| `parent_id` | NULL (ROOT) / ROOT의 UUID (SUB) | 계층 구조 |
| `title_ko` | BERTopic 키워드 → Gemini 네이밍 | 예: "트럼프 관세 협상" |
| `representative_country_id` | 해당 이슈 기사 다수 국가 | countries 조회 |
| `hot_score` | 군집 크기(기사 수) 기반 계산 | 클수록 핫한 이슈 |
| `article_count` | 연결 기사 수 캐시 | articles UPDATE 시 같이 갱신 |
| `embedding` | 군집 내 기사 임베딩 평균 | VECTOR(384) |
| `pipeline_run_id` | 해당 배치의 pipeline_runs.id | 배치 이력 추적용 |

---

## 6. 현재 수집기에서 누락된 항목 및 대응 방안

### (1) `thumbnail_url` 미수집
- 현재 크롤러가 기사 썸네일을 수집하지 않음
- ERD에 컬럼은 있으나 NULL 허용이므로 즉각 문제는 없음
- 추후 필요 시 크롤러에 OG image 파싱 추가 가능

### (2) `news_sources.domain` 자동 추출 필요
- 현재 `source_name`(언론사명 문자열)만 수집함
- `domain`은 UNIQUE + NOT NULL이므로 기사 URL에서 자동 추출하는 로직 필요
  - 예: `https://news.yahoo.co.jp/articles/...` → `news.yahoo.co.jp`

### (3) `external_id` 미추출
- UNIQUE(source_id, external_id) 제약을 활용하려면 URL에서 파싱 필요
- 우선 `url` UNIQUE 제약으로 중복 방지 충분하므로 NULL 허용으로 운용 가능

### (4) 아랍어(ar) / 영어(en) 기사 번역
- 한국·일본어 기사도 번역이 필요하지만, 아랍어 기사는 특히 `translated_title_ko` 없이는 서비스 노출 불가
- 번역 단계(TRANSLATED) 우선순위를 아랍어 > 일어 > 영어 순서로 처리 권장

### (5) `article_topics` 매핑 시점
- 수집 시점에는 토픽 태깅이 불가 (LLM 분석 필요)
- 클러스터링 또는 Gemini 요약 생성 단계에서 추가하는 것이 적합

---

## 7. ERD 설계와 서비스 플로우 일치 여부 판단

| 서비스 플로우 요소 | ERD 지원 여부 | 비고 |
|---|---|---|
| 나라별 Top 10 이슈 조회 | ✅ | `issues WHERE issue_type='ROOT' AND representative_country_id=? ORDER BY hot_score DESC LIMIT 10` |
| 이슈 세부 키워드 조회 | ✅ | `issues WHERE issue_type='SUB' AND parent_id=?` |
| 이슈 클릭 시 요약 생성 | ✅ | `issue_summaries` + `issue_summary_articles` |
| 개인화 영향 분석 | ✅ | `user_profiles`, `user_job_categories`, `user_interest_topics` 참조 |
| 연관 국가 입장 | ✅ | `article_countries` + `countries` |
| 기사 중복 방지 | ✅ | `articles.url` UNIQUE |
| 배치 실행 이력 | ✅ | `pipeline_runs` |
| 벡터 유사도 검색 | ✅ | `articles.embedding`, `issues.embedding` + HNSW 인덱스 |

→ **전반적으로 서비스 플로우와 잘 일치함.**

단, 아래 두 가지는 백엔드 팀과 협의 필요:

1. **`news_sources.domain` NOT NULL 제약**: 크롤러 단에서 URL 파싱으로 자동 추출하거나, 사전 시드 데이터로 등록하는 방식 중 하나를 확정해야 함.

2. **`countries` 시드 데이터**: `article_countries` 저장 시 `country_id`를 조회해야 하므로, 서비스 사용 국가(KR, JP, US, AE)가 사전에 `countries` 테이블에 INSERT되어 있어야 함. 배포 시 Flyway 마이그레이션에 포함 필요.
