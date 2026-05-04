# Jira 스토리 정의 — 데이터 수집 & 클러스터링 파트

최종 수정: 2026-04-30  
담당자: 서미영 (japan/arab/clustering), 한정희 (korea/usa)

> **진행 상태 표기**
> - ✅ 완료 (브랜치 `feature/data-collection-my` 구현 및 커밋)
> - 🔄 진행 중
> - ⬜ 미완료

---

## 변경 이력 (기존 계획 대비)

| 항목 | 기존 계획 | 현재 |
|------|----------|------|
| 수집 국가 | 5개국 | 4개국 (JP, SA, KR, US) |
| 일본 수집 방식 | GNews API | Playwright Yahoo News 크롤러 |
| 아랍 GNews 플랜 | Essential (실시간, 25건/호출) | 기업용 플랜 체험판 (실시간, 카테고리 지원) |
| 아랍 카테고리 | general·nation·business 3개 | general·nation·business·world 4개 (`_TOPICS` 리스트로 관리) |
| DB 배치 추적 테이블 | `clustering_runs` | `pipeline_runs` |
| 클러스터 저장 테이블 | `issue_clusters` (depth=1/2) | `issues` + `sub_issues` (2개 테이블 분리) |
| 기사-클러스터 매핑 | `article_cluster_map` | `articles.issue_id` + `articles.sub_issue_id` (직접 FK) |
| 클러스터 활성화 | `is_active` 플래그 | 배치마다 새 레코드 생성 + `pipeline_run_id` FK |
| 국가별 순위 | 런타임 ORDER BY | `country_rank` 사전계산 후 저장 |
| DB 마이그레이션 | Flyway V1~V5 | `db.sql` + `db-modify.sql` 직접 실행 |
| 임베딩 차원 | issues/sub_issues VECTOR(1536) | VECTOR(384) — 파이프라인 모델과 통일 |

---

## E6. 데이터 수집 파이프라인

---

### ✅ S6-1. 공유 데이터 모델 및 환경 설정

**작업 목적**
- 4개국 수집기가 동일한 데이터 구조를 사용하도록 공유 모델을 정의하고, API 키 환경변수를 설정한다.

**배경 / 문제**
- 수집기마다 필드명이 다르면 전처리·클러스터링 단계에서 AttributeError가 발생할 수 있음.
- Pydantic v2 `BaseModel`로 공유 스키마를 강제하면 팀원 간 인터페이스가 통일됨.

**작업 내용**
- T6-1-1. ✅ `Article` / `ClusterResult` Pydantic 모델 정의 (`app/collection/models.py`)
- T6-1-2. ✅ GNews / NYT API 키를 `Settings` dataclass에 선언 (`app/core/config.py`) — 한국은 크롤링이라 Naver API 키 불필요
- T6-1-3. ✅ 데이터 파이프라인 의존성 추가 (`requirements.txt`: bertopic, sentence-transformers, umap-learn, hdbscan, playwright, pandas, numpy, apscheduler)

**완료 조건 (Acceptance Criteria)**
- [x] `Article` 필드: title, content, url, category, published_at, collected_at, source_name, country, country_code, lang, content_len, clean_text
- [x] `ClusterResult` 필드: topic_id, rank, article_count, keywords, issue_name, article_indices
- [x] API 키 2종 (gnews_api_key, nyt_api_key)이 `.env`에서 로드됨 (한국 크롤링, 일본 크롤링은 API 키 불필요)

---

### ✅ S6-2. 일본 Yahoo News Playwright 크롤러 구현

**작업 목적**
- Yahoo Japan 뉴스 카테고리 페이지(JS 렌더링)에서 기사를 수집한다.

**배경 / 문제**
- Yahoo Japan은 JS 렌더링 페이지라 `requests`로는 기사 목록을 가져올 수 없어 Playwright 사용.
- 기사 본문 페이지는 정적 HTML이라 본문 수집은 `requests`로 처리 (속도 최적화).
- `world` 카테고리는 전 세계 기사가 혼입되어 일본 클러스터 품질을 떨어뜨리므로 제외.

**작업 내용**
- T6-2-1. ✅ Playwright 비동기 크롤러 구현 — 8개 카테고리 URL 목록 수집 (`_fetch_urls()`)
- T6-2-2. ✅ 기사 본문 수집 함수 구현 — `requests` + BeautifulSoup, 0.3초 딜레이 (`_get_article()`)
- T6-2-3. ✅ `Article` 모델로 정규화 (`country_code="jp"`, `lang="ja"`, 카드 타입 2종 처리)

**완료 조건 (Acceptance Criteria)**
- [x] 8개 카테고리(topix/domestic/business/entertainment/sports/IT/science/local)에서 기사 수집
- [x] 각 기사의 title·content·url·published_at이 `Article` 모델로 반환됨
- [x] IP 차단 방지를 위해 기사 간 0.3초 딜레이 적용

---

### ✅ S6-3. 아랍 GNews API 수집기 구현

**작업 목적**
- GNews 기업용 플랜으로 카테고리별 아랍어(사우디) 뉴스를 수집한다.

**배경 / 문제**
- 알자지라 등 아랍 주요 언론사는 크롤러 차단이 심해 합법적 API 사용.
- GNews 기업용 플랜 체험판 사용 중 (실시간, 카테고리 지원).
- 노트북 원본 코드에 `country_code="ar"` 버그 있었음 — `ar`은 언어 코드, 국가 코드는 `sa`(사우디).

**작업 내용**
- T6-3-1. ✅ `httpx.AsyncClient`로 GNews API 비동기 호출 구현 (`country="sa"`, `lang="ar"`)
- T6-3-2. ✅ `country_code="sa"` 버그 수정 (노트북의 `"ar"` → `"sa"`)
- T6-3-3. ✅ `_TOPICS` 리스트 기반 카테고리별 루프 수집 구현, API 응답 → `Article` 모델 정규화

**완료 조건 (Acceptance Criteria)**
- [x] GNews API에서 아랍어 기사가 정상 수집됨
- [x] `country_code="sa"` (ISO 3166-1 국가 코드)로 저장됨
- [x] 카테고리별 수집 구현 — `_TOPICS` 리스트 수정만으로 카테고리 변경 가능
- [x] 각 기사의 `category` 필드에 실제 수집 카테고리가 저장됨

---

### ⬜ S6-4. 한국 네이버 뉴스 크롤러 구현

**담당**: 한정희  
**작업 목적**
- 네이버 뉴스를 카테고리별로 크롤링하여 한국어 뉴스를 수집한다.

**배경 / 문제**
- 네이버 뉴스 검색 API는 카테고리 파라미터가 없어 정치·경제·사회 등 분야별 수집이 불가.
- 카테고리 분류 없이 수집하면 클러스터링 품질이 떨어지므로 크롤링 방식으로 결정.
- 구현 완료 후 `app/collection/collector.py` 44~45번째 줄 주석 해제 필요.

**작업 내용**
- T6-4-1. 네이버 뉴스 카테고리별 크롤러 구현 (`country_code="kr"`, `lang="ko"`)
- T6-4-2. `app/collection/sources/korea.py` 파일 생성
- T6-4-3. `collector.py`에서 주석 해제 및 통합 테스트

**완료 조건 (Acceptance Criteria)**
- [ ] 카테고리별 한국어 기사가 `Article` 모델로 정상 반환됨
- [ ] `collector.py`에서 주석 해제 시 전체 수집 흐름에 통합됨

---

### ⬜ S6-5. 미국 NYT API 수집기 구현

**담당**: 한정희  
**작업 목적**
- NYT API로 영어(미국) 뉴스를 수집한다.

**배경 / 문제**
- NYT API 키는 `config.py`에 이미 선언됨. `.env`에 값만 추가하면 됨.
- 구현 완료 후 `collector.py` 주석 해제 필요.

**작업 내용**
- T6-5-1. `fetch_usa_articles()` async 함수 구현 (`country_code="us"`, `lang="en"`)
- T6-5-2. `app/collection/sources/usa.py` 파일 생성
- T6-5-3. `collector.py`에서 주석 해제 및 통합 테스트

**완료 조건 (Acceptance Criteria)**
- [ ] 영어 기사가 `Article` 모델로 정상 반환됨
- [ ] `collector.py`에서 주석 해제 시 전체 수집 흐름에 통합됨

---

### ✅ S6-6. 전처리 모듈 구현

**작업 목적**
- 4개국 수집 결과를 합쳐 중복과 노이즈를 제거하고 클러스터링 입력 텍스트(`clean_text`)를 생성한다.

**배경 / 문제**
- 전처리는 4개국 기사를 모두 받은 뒤 한 번에 처리하므로 수집기 구현 이후에 완성된다.
- URL 중복 제거는 DB `UNIQUE(url)` 제약으로도 처리되지만, 메모리 단에서 미리 제거하면 불필요한 임베딩 비용을 줄일 수 있음.
- content가 너무 짧은 기사(≤100자)는 클러스터링 품질을 떨어뜨림.

**작업 내용**
- T6-6-1. ✅ URL 기반 중복 제거 (`seen_urls` set)
- T6-6-2. ✅ content_len ≤ 100 기사 필터링
- T6-6-3. ✅ `clean_text` 생성 (title + " " + content), `group_by_country()` 국가별 분리

**완료 조건 (Acceptance Criteria)**
- [x] 동일 URL 기사가 중복 제거됨
- [x] content 100자 이하 기사가 필터링됨
- [x] `clean_text`가 채워진 `Article` 리스트가 국가 코드별 dict로 반환됨
- [ ] 4개국 통합 시 전처리 결과 최종 검증 (S6-4·S6-5 완료 후)

---

## E7. 클러스터링 파이프라인

---

### ✅ S7-1. DB 스키마 수정 및 문서화

**작업 목적**
- 파이프라인이 DB에 결과를 저장할 수 있도록 기존 `db.sql`의 4가지 구조 문제를 수정한다.

**배경 / 문제**
- 기존 DB와 파이프라인 코드를 비교한 결과 4가지 문제 발견:
  1. `issues`/`sub_issues` 임베딩 VECTOR(1536) — 파이프라인 모델(384차원)과 불일치
  2. `articles`에 `issue_id` 직접 FK 없음 — 1차 클러스터링 후 기사 조회 불가
  3. `countries`/`news_sources` 초기 데이터 없음 — FK 오류로 INSERT 실패
  4. 배치 실행 추적 테이블 없음 — "3시 배치 일본 Top 10" 쿼리 불가

**작업 내용**
- T7-1-1. ✅ `pipeline_runs` 테이블 신규 추가 (id, run_at UNIQUE, status, total_articles)
- T7-1-2. ✅ `issues`/`sub_issues`에 `pipeline_run_id` FK + `country_rank INT` 컬럼 추가
- T7-1-3. ✅ `issues`/`sub_issues` 임베딩 VECTOR(1536) → VECTOR(384) 변경
- T7-1-4. ✅ `articles`에 `issue_id` FK 추가 (1차 클러스터링 직접 연결)
- T7-1-5. ✅ 4개국/4개 출처 초기 데이터 INSERT (countries, news_sources)
- T7-1-6. ✅ `db-modify.sql`, `db-modify.md`, `db-modify-reason.md` 작성

**완료 조건 (Acceptance Criteria)**
- [x] `db-modify.sql` 실행 시 오류 없이 스키마 변경 완료
- [x] 변경 이유가 `db-modify-reason.md`에 문서화됨
- [ ] 실제 DB 서버에 `db-modify.sql` 적용 완료 ← **파이프라인 테스트 전 필수**

---

### ✅ S7-2. 임베딩 모듈 구현

**작업 목적**
- 기사 텍스트를 384차원 다국어 임베딩 벡터로 변환하는 모듈을 구현한다.

**배경 / 문제**
- `paraphrase-multilingual-MiniLM-L12-v2` 모델은 약 400MB. 요청마다 로드하면 배치 시간이 크게 늘어남.
- Singleton 패턴으로 프로세스당 1회만 로드하고 재사용.

**작업 내용**
- T7-2-1. ✅ 모델 싱글톤 로더 구현 (`_model` 전역 변수, 최초 호출 시 로드)
- T7-2-2. ✅ `embed_texts(texts) → ndarray (N, 384)` 함수 구현
- T7-2-3. ✅ `app/clustering/embedder.py` 파일 구성

**완료 조건 (Acceptance Criteria)**
- [x] 50개 언어 기사 텍스트가 384차원 벡터로 변환됨
- [x] 모델이 프로세스당 1회만 로드됨

---

### ✅ S7-3. BERTopic 1차 클러스터링 구현

**작업 목적**
- 국가별로 독립 BERTopic을 실행하여 Top 10 이슈를 추출하고 `country_rank`를 사전 계산한다.

**배경 / 문제**
- 다국어 기사를 하나의 BERTopic에 넣으면 언어 간 클러스터 오염이 발생. 국가별 독립 실행으로 해결.
- 국가별 수집 건수가 다르므로 `min_cluster_size`를 기사 수에 따라 동적으로 조정.
- `country_rank`를 API 응답 시 계산하면 느리므로 클러스터링 시점에 사전 계산해서 저장.

**작업 내용**
- T7-3-1. ✅ 국가별 BERTopic 실행 함수 구현 (UMAP n_components=5, HDBSCAN, random_state=42)
- T7-3-2. ✅ 적응형 `min_cluster_size` 설정 (기사 수 <150 → 2, <300 → 3, else → 5)
- T7-3-3. ✅ noise(-1) 토픽 제외, article_count 기준 `country_rank` 1~10 사전 계산
- T7-3-4. ✅ `dict[country_code, {model, topics, results}]` 반환 구조

**완료 조건 (Acceptance Criteria)**
- [x] 국가별 Top 10 이슈(ClusterResult)가 추출됨
- [x] `country_rank`가 1~10으로 사전 계산됨
- [x] noise 기사(-1 토픽)가 결과에서 제외됨

---

### ✅ S7-4. 2차 클러스터링 뼈대 구현 (MVP)

**작업 목적**
- 1차 이슈 내 기사를 세부 주제로 분류하는 2차 클러스터링을 뼈대 구현한다.

**배경 / 문제**
- MVP 단계에서는 1차 클러스터링 결과 검증이 우선. 2차 클러스터링은 1차 확인 후 활성화.
- 기사 수 6건 미만인 클러스터는 세부 분류가 의미 없어 건너뜀.

**작업 내용**
- T7-4-1. ✅ `build_cluster_hierarchy()` 구현 — MVP: 빈 dict 반환 (2차 클러스터링 비활성)
- T7-4-2. ✅ `build_sub_clusters()` 구현 — 기사 수 ≥ 6인 클러스터만 2차 BERTopic 실행 (비활성 대기)

**완료 조건 (Acceptance Criteria)**
- [x] `build_cluster_hierarchy()` 호출 시 오류 없이 빈 dict 반환
- [ ] 1차 결과 검증 완료 후 `build_cluster_hierarchy()`에서 `build_sub_clusters()` 호출 활성화

---

### ⬜ S7-5. 파이프라인 DB 저장 구현

**작업 목적**
- 수집·클러스터링 결과를 DB에 저장하는 전체 흐름을 구현한다.

**배경 / 문제**
- 현재 파이프라인은 수집·클러스터링 결과를 콘솔 출력만 하고 DB에 저장하지 않음.
- DB 저장 순서가 FK 의존성을 지켜야 함 (pipeline_runs → articles → issues → articles.issue_id 업데이트 → sub_issues → pipeline_runs COMPLETE).

**작업 내용**
- T7-5-1. `pipeline_runs` INSERT (`status='RUNNING'`, `run_at=현재 정시각`)
- T7-5-2. `articles` INSERT — `ON CONFLICT (url) DO NOTHING`, `source_id`/`country_id` FK 매핑
- T7-5-3. 임베딩 생성 → `articles.embedding` UPDATE, `processing_status='CLUSTERED'`
- T7-5-4. `issues` INSERT — `pipeline_run_id`, `country_rank`, `embedding` (384차원), `representative_country_id`
- T7-5-5. `articles.issue_id` UPDATE (1차 클러스터 소속 기사)
- T7-5-6. `sub_issues` INSERT (2차 클러스터링 활성화 후) + `articles.sub_issue_id` UPDATE
- T7-5-7. `pipeline_runs` UPDATE (`status='COMPLETED'`, `total_articles=N`)
- T7-5-8. RUNNING 상태 2시간 이상 배치 → `FAILED` 처리 (좀비 방지)

**완료 조건 (Acceptance Criteria)**
- [ ] 배치 1회 실행 후 `pipeline_runs`에 COMPLETED 레코드가 생성됨
- [ ] 수집된 기사가 `articles` 테이블에 저장됨 (중복 URL 무시)
- [ ] 1차 클러스터 결과가 `issues` 테이블에 `pipeline_run_id` + `country_rank`와 함께 저장됨
- [ ] `articles.issue_id`가 해당 이슈 UUID로 업데이트됨
- [ ] 저장 실패 시 트랜잭션 롤백 및 `pipeline_runs.status='FAILED'` 처리

---

### ⬜ S7-6. 이슈 네이밍

**작업 목적**
- 클러스터 키워드에서 사용자가 읽기 쉬운 이슈 이름(`title_ko`)을 생성한다.

**배경 / 문제**
- BERTopic 자동 레이블(`0_치료_ai_있다_연구`)은 UI에 그대로 노출 불가.
- 현재 `issues.title_ko`는 BERTopic 키워드 문자열로 임시 저장 예정.

**작업 내용**
- T7-6-1. Gemini API 연동 — 키워드 배열 + 대표 기사 제목 3개 → 2~4단어 이슈명 생성 프롬프트
- T7-6-2. `issues.title_ko` UPDATE
- T7-6-3. LLM 호출 실패 시 BERTopic 키워드 문자열로 fallback 처리

**완료 조건 (Acceptance Criteria)**
- [ ] 모든 이슈에 `title_ko`가 채워짐
- [ ] 이슈 이름이 2~4단어로 핵심 주제를 표현함
- [ ] LLM 실패 시 BERTopic 키워드로 자동 대체됨

---

### ⬜ S7-7. 1시간 배치 스케줄러 통합

**작업 목적**
- 수집 → 전처리 → DB 저장 → 임베딩 → 클러스터링 → 이슈 네이밍 → DB 저장 전체 흐름을 1시간마다 자동 실행한다.

**배경 / 문제**
- APScheduler `AsyncIOScheduler`가 이미 설정되어 있으나 collect job만 연결된 상태.
- 전체 파이프라인이 1시간을 초과하면 다음 배치와 겹침. 단계별 소요 시간 측정 필요.
- 배치 실패 시 Mattermost 알림으로 팀에 통보.

**작업 내용**
- T7-7-1. 스케줄러에 클러스터링·DB저장 job 연결 (collect → cluster → db_save 순차 실행)
- T7-7-2. 단계별 소요 시간 측정 로그 기록
- T7-7-3. 배치 실패 시 Mattermost webhook 알림 발송
- T7-7-4. RUNNING 2시간 초과 배치 자동 FAILED 처리 (스케줄러 시작 시 1회 실행)

**완료 조건 (Acceptance Criteria)**
- [ ] 1시간마다 전체 파이프라인이 자동 실행됨
- [ ] 전체 배치 1회 소요 시간이 60분 이내
- [ ] 단계별 소요 시간이 로그에 기록됨
- [ ] 배치 실패 시 Mattermost 알림이 발송됨
- [ ] 2시간 이상 RUNNING인 배치가 FAILED로 자동 처리됨

---

### ✅ S6-7. 일본 수집기 품질 개선 (15점)

**작업 목적**
- S6-2에서 구현한 일본 수집기의 버그를 수정하고 본문 수집 품질을 고도화한다.

**배경 / 문제**
- 기사 본문이 JS 렌더링 방식임에도 `requests`로 수집하여 전 기사 본문 0자 발생.
- 여러 페이지로 나뉜 기사에서 첫 페이지 본문만 수집되는 문제.
- Yahoo Japan HTML에 `datetime="datetime"` 리터럴이 들어있어 `published_at`이 항상 수집 시각으로 fallback.
- Pydantic v2 `@field_validator`가 기본값 필드에 실행되지 않아 `content_len`이 항상 0 (4개국 공통 버그).
- `collector.py`와 `japan.py` 각각 Playwright 인스턴스를 생성하여 메모리 이중 사용.

**작업 내용**

- T6-7-1. ✅ **기사 본문 Playwright 전환 + 다중 페이지 수집** (3점)
  - `_get_article()`을 `requests` → `async Playwright` 방식으로 전환
  - `while True` 루프 + `次へ` 버튼 자동 클릭으로 모든 페이지 본문 합산 수집
  - 카테고리 탭(`category_page`)과 본문 탭(`article_page`) 분리하여 상태 충돌 방지

- T6-7-2. ✅ **`_clean_content` 노이즈 제거 패턴 강화** (3점)
  - 기존 4개 패턴에서 9개로 확장
  - 추가 패턴: 사진 설명(`写真＝`, `画像`), 페이지네이션(`前へ...次へ`), 리액션 버튼(`記事に関する報告`), 최종 업데이트 푸터(`最終更新`)

- T6-7-3. ✅ **`published_at` datetime 리터럴 속성값 파싱 오류 수정** (3점)
  - Yahoo Japan `<time datetime="datetime">` 리터럴 감지 후 무시
  - `<time>` 태그 텍스트에서 `5/3(日) 8:10` 패턴 직접 파싱하는 단계 추가
  - `pub_str`이 `"datetime"` 문자열일 때 truthy로 판정되어 카테고리 날짜도 덮어쓰는 이중 함정 수정

- T6-7-4. ✅ **`fetch_japan_articles` browser 파라미터 방식으로 분리** (3점)
  - `collector.py`에서 Playwright 인스턴스를 생성 후 `browser` 파라미터로 전달
  - `japan.py` 내부에서 Playwright를 이중 생성하던 구조 제거
  - `__main__` 단독 실행 시에도 동작하도록 `async_playwright` 블록 추가

- T6-7-5. ✅ **`content_len` Pydantic @model_validator 버그 수정** (3점)
  - `@field_validator`는 기본값 필드에 실행되지 않는 Pydantic v2 특성으로 항상 0 반환
  - `@model_validator(mode="after")`로 교체 — 4개국 전체에 적용됨

**완료 조건 (Acceptance Criteria)**
- [x] 388건 수집, 본문 없음 0건, 평균 1290자
- [x] 다중 페이지 기사 전체 내용 수집됨 (최대 8229자 확인)
- [x] `published_at`이 실제 기사 발행일로 저장됨
- [x] `content_len`이 모든 기사에서 올바른 값으로 계산됨

---

### ⬜ S6-8. 아랍 수집기 본문 품질 개선 (3점)

**작업 목적**
- GNews 기업용 플랜 응답의 본문 길이를 확인하고, 부족하면 Playwright 크롤링으로 전환한다.

**배경 / 문제**
- GNews 무료 플랜 기준 content가 ~260자로 잘림.
- 기업용 플랜 사용 예정이나 실제 응답 content 길이 확인 필요.
- 짧을 경우 BERTopic 임베딩 품질 저하 → 클러스터링 신뢰도 하락.

**작업 내용**

- T6-8-1. ⬜ **GNews 기업용 플랜 응답 길이 확인 및 필요 시 Playwright 전환** (3점)
  - 기업용 플랜 API 응답 content 길이 실측
  - 충분하면 현행 유지, 짧으면 GNews URL로 Playwright 접속해 본문 전문 추출
  - 크롤링 실패 시 GNews 제공 content로 fallback 처리

**완료 조건 (Acceptance Criteria)**
- [ ] 아랍 기사 content 길이 실측 완료
- [ ] 부족할 경우 Playwright 크롤링 전환 후 260자 이상 수집 확인

---

### ⬜ S6-9. 한국 수집기 메타데이터 품질 개선 (6점)

**작업 목적**
- 한국 수집기의 `published_at`, `source_name` 두 가지 메타데이터 수집 오류를 수정한다.

**배경 / 문제**
- 현재 `published_at`이 항상 `collected_at`(수집 시각)과 동일하게 저장됨 → 시간순 정렬 불가.
- 현재 `source_name`이 항상 `"네이버뉴스"` 고정값 → `news_sources` 테이블에 의미없는 데이터.
- 네이버 뉴스 기사 상세 페이지에 실제 발행일과 언론사명이 HTML에 존재함.

**작업 내용**

- T6-9-1. ⬜ **`published_at` 실제 기사 발행일 파싱** (3점)
  - 네이버 뉴스 기사 상세 페이지의 `<span class="media_end_head_info_datestamp_time">` 태그에서 발행일 추출
  - 파싱 실패 시 `collected_at`으로 fallback 처리

- T6-9-2. ⬜ **`source_name` 실제 언론사명 추출** (3점)
  - 네이버 뉴스 기사 상세 페이지의 언론사 로고 `alt` 속성(`.media_end_head_top_logo_img[alt]`) 등에서 실제 언론사명 추출
  - 추출 실패 시 `"네이버뉴스"` 유지

**완료 조건 (Acceptance Criteria)**
- [ ] `published_at`이 실제 기사 발행일로 저장됨
- [ ] `source_name`에 실제 언론사명(`조선일보`, `한겨레` 등)이 저장됨

---

### ⬜ S6-10. 미국 수집기 데이터 품질 개선 (6점)

**작업 목적**
- 미국 수집기의 `published_at` 파싱 오류를 수정하고 본문 길이를 개선한다.

**배경 / 문제**
- NYT API가 `published_at`을 `"2026-05-03T10:00:00+0000"` 형식으로 반환하는데 `+0000`은 ISO 8601 비표준 → Pydantic 파싱 실패 가능.
- NYT API는 본문 전문을 제공하지 않아 `abstract`(1~2문장)만 저장됨 → 클러스터링 품질 저하.

**작업 내용**

- T6-10-1. ⬜ **`published_at` "+0000" 문자열 포맷 변환** (3점)
  - `pub_date.replace("+0000", "+00:00")` 변환 후 `datetime.fromisoformat()` 파싱
  - 변환 실패 시 `collected_at`으로 fallback 처리

- T6-10-2. ⬜ **content 개선 — abstract + lead_paragraph 합산** (3점)
  - NYT API 응답의 `abstract`와 `lead_paragraph` 두 필드를 합산하여 `content`에 저장
  - 중복 문장 제거 후 합산 (abstract가 lead_paragraph의 첫 문장인 경우 많음)

**완료 조건 (Acceptance Criteria)**
- [ ] `published_at`이 Pydantic 파싱 오류 없이 저장됨
- [ ] `content`가 abstract 단독 대비 길이 증가됨

---

## 전체 진행 현황

| 에픽 | 스토리 | 상태 | 담당 |
|------|--------|------|------|
| E6 | S6-1. 공유 모델 & 환경 설정 | ✅ 완료 | 서미영 |
| E6 | S6-2. 일본 Playwright 크롤러 | ✅ 완료 | 서미영 |
| E6 | S6-3. 아랍 GNews API 수집기 | ✅ 완료 | 서미영 |
| E6 | S6-4. 한국 네이버 뉴스 크롤러 | ⬜ 미완료 | 한정희 |
| E6 | S6-5. 미국 NYT 수집기 | ⬜ 미완료 | 한정희 |
| E6 | S6-6. 전처리 모듈 | ✅ 완료 | 서미영 |
| E6 | S6-7. 일본 수집기 품질 개선 | ✅ 완료 | 서미영 |
| E6 | S6-8. 아랍 수집기 본문 품질 개선 | ⬜ 미완료 | 서미영 |
| E6 | S6-9. 한국 수집기 메타데이터 개선 | ⬜ 미완료 | 서미영 |
| E6 | S6-10. 미국 수집기 데이터 품질 개선 | ⬜ 미완료 | 서미영 |
| E7 | S7-1. DB 스키마 수정 & 문서화 | ✅ 완료 | 서미영 |
| E7 | S7-2. 임베딩 모듈 | ✅ 완료 | 서미영 |
| E7 | S7-3. BERTopic 1차 클러스터링 | ✅ 완료 | 서미영 |
| E7 | S7-4. 2차 클러스터링 뼈대 (MVP) | ✅ 완료 | 서미영 |
| E7 | S7-5. 파이프라인 DB 저장 | ⬜ 미완료 | 서미영 |
| E7 | S7-6. 이슈 네이밍 | ⬜ 미완료 | 서미영 |
| E7 | S7-7. 배치 스케줄러 통합 | ⬜ 미완료 | 서미영 |
