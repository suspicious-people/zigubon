# DB 수정 이유 분석서

작성일: 2026-04-30

기존 `db.sql`을 데이터 파이프라인(`apps/ai-service/`)과 비교 분석한 결과다.
전체를 다시 짤 필요는 없고 구조적으로 4가지 문제가 있어서 그것만 수정한다.

---

## 기존 db.sql 구조 분석

### 뉴스 관련 테이블 관계도

```
countries ──────────────────────────────────┐
                                             │ representative_country_id
news_sources ──┐                         issues ──────────────────────────┐
               │ source_id                   │                            │
            articles                    sub_issues                   issue_topics
               │ sub_issue_id               │
               └──────────────────────────── ┘
```

### 각 테이블 역할 요약

| 테이블 | 역할 |
|--------|------|
| `countries` | 국가 마스터 (iso2, iso3, 한글명) |
| `news_sources` | 언론사/수집 출처 마스터 |
| `articles` | 수집된 기사 원문 + 번역 + 임베딩 |
| `issues` | 1차 클러스터링 결과 = 이슈 |
| `sub_issues` | 2차 클러스터링 결과 = 세부 이슈 |
| `article_countries` | 기사-국가 매핑 |
| `article_topics` | 기사-토픽 매핑 |
| `issue_topics` | 이슈-토픽 매핑 |

---

## 문제 1. issues / sub_issues 임베딩 차원 불일치

### 기존 db.sql 코드

```sql
CREATE TABLE issues (
    ...
    embedding VECTOR(1536),   -- ← 1536차원
    ...
);

CREATE TABLE sub_issues (
    ...
    embedding VECTOR(1536),   -- ← 1536차원
    ...
);

CREATE TABLE articles (
    ...
    embedding VECTOR(384),    -- ← 384차원
    ...
);
```

### 무엇이 문제인가

같은 DB 안에서 `articles`는 384차원, `issues`와 `sub_issues`는 1536차원으로 서로 다르다.

**1536차원이 나온 배경**

1536은 OpenAI `text-embedding-ada-002` 모델의 출력 차원이다.
DB를 처음 설계할 때 이슈 임베딩에 OpenAI 모델을 쓸 것을 염두에 뒀거나,
또는 `articles`의 384차원과 통일하지 않고 임의로 넣은 것으로 보인다.

**파이프라인이 쓰는 임베딩 모델**

우리 파이프라인은 `paraphrase-multilingual-MiniLM-L12-v2` 모델 하나만 쓴다.
이 모델의 출력 차원은 **384**다.

```python
# apps/ai-service/app/clustering/embedder.py
_MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"
# 이 모델은 항상 384차원 벡터를 반환한다
```

**실제 발생하는 에러**

이슈 임베딩을 DB에 저장하려고 하면:
```
ERROR: expected 384 dimensions, not 1536
```

pgvector는 컬럼에 선언된 차원과 삽입하려는 벡터의 차원이 다르면 INSERT 자체를 거부한다.

**왜 issues도 384차원 임베딩이 필요한가**

이슈 임베딩은 두 가지 용도로 쓰인다.
1. 지구본에서 이슈 버블 클릭 → 유사 이슈 추천 (벡터 유사도 검색)
2. 새로 들어온 기사가 기존 이슈와 유사한지 판단 (기사 임베딩과 이슈 임베딩 비교)

두 용도 모두 기사 임베딩과 이슈 임베딩이 **같은 벡터 공간**에 있어야 거리 계산이 의미 있다.
다른 모델로 만든 벡터끼리 거리를 재는 건 의미가 없다.

**결론**: `issues`와 `sub_issues`의 임베딩도 384차원으로 통일해야 한다.

---

## 문제 2. 기사와 이슈 사이 직접 연결 고리 없음

### 기존 db.sql 코드

```sql
CREATE TABLE articles (
    ...
    sub_issue_id UUID REFERENCES sub_issues(id) ON DELETE SET NULL,
    -- ← articles는 sub_issues에만 연결됨. issues와 직접 연결 없음.
    ...
);
```

### 무엇이 문제인가

현재 DB에서 기사가 이슈와 연결되는 경로:

```
articles.sub_issue_id → sub_issues.id → sub_issues.issue_id → issues.id
```

기사가 최상위 이슈에 닿으려면 sub_issues를 반드시 거쳐야 한다.

**MVP 단계에서 생기는 문제**

계획서에 명시했듯이 MVP에서는 1차 클러스터링만 먼저 한다.
2차 클러스터링(sub_issues 생성)은 1차 결과 확인 후에 추가한다.

```
MVP 실행 흐름:
1차 클러스터링 완료 → issues 레코드 생성됨
2차 클러스터링 미완 → sub_issues 레코드 없음
                    → articles.sub_issue_id = NULL (전부)
```

이 상태에서 "트럼프 관세 이슈에 속한 기사 목록을 가져와라"는 쿼리를 짜면:

```sql
-- 현재 구조로는 sub_issues가 없으면 이 쿼리가 빈 결과를 반환함
SELECT a.*
FROM articles a
JOIN sub_issues si ON a.sub_issue_id = si.id
WHERE si.issue_id = '트럼프-관세-이슈-uuid';
-- → 0건 (sub_issue_id가 전부 NULL이라서)
```

**이슈 상세 페이지가 작동하지 않는다**

서비스 플로우에서 이슈 버블을 클릭하면 이슈 상세 페이지가 열리고
"이 이슈에 속한 기사 n개 바탕으로 Gemini가 요약 생성"을 한다.
기사 목록을 가져올 수 없으면 이 기능 전체가 막힌다.

**2차 클러스터링 완료 후에도 생기는 문제**

2차 클러스터링은 1차 이슈 내 기사를 세부 주제로 나눈다.
나누는 과정에서 기사 수가 적으면 어떤 sub_issue에도 배정되지 않는 기사가 나온다.
(`hierarchy_builder.py`에 `len(indices) < 6` 이하면 sub_cluster 안 만듦)
그 기사들은 영구적으로 어느 이슈에도 연결되지 못한다.

**결론**: `articles` 테이블에 `issue_id`를 직접 추가해야 한다.

```
수정 후 연결 구조:
articles.issue_id     → issues.id     (1차 클러스터링 후 바로 채워짐)
articles.sub_issue_id → sub_issues.id (2차 클러스터링 후 채워짐, NULL 허용)
```

---

## 문제 3. news_sources / countries 초기 데이터 없음

### 기존 db.sql 코드

```sql
CREATE TABLE articles (
    source_id BIGINT NOT NULL REFERENCES news_sources(id) ON DELETE RESTRICT,
    -- ← NOT NULL + FK. news_sources에 레코드 없으면 INSERT 불가
    ...
);

CREATE TABLE issues (
    representative_country_id BIGINT REFERENCES countries(id) ON DELETE SET NULL,
    -- ← countries에 레코드 없으면 FK 오류
    ...
);
```

### 무엇이 문제인가

`db.sql`은 테이블 구조(DDL)만 정의하고 초기 데이터(DML)는 없다.

파이프라인이 기사를 저장하려면:
```
articles.source_id → news_sources 테이블에 해당 언론사가 미리 있어야 함
```

파이프라인이 이슈를 저장하려면:
```
issues.representative_country_id → countries 테이블에 해당 국가가 미리 있어야 함
```

둘 다 없으면 INSERT 시 FK 오류가 발생한다.

```
ERROR: insert or update on table "articles" violates foreign key constraint
DETAIL: Key (source_id)=(?) is not present in table "news_sources".
```

이것은 DB 구조 설계 문제가 아니라 초기 데이터 누락 문제다.
우리 파이프라인이 수집하는 출처는 4개(야후재팬, GNews, 네이버, NYT)로 고정이므로
미리 INSERT해두면 된다.

---

## 문제 4. 클러스터링 결과의 시간 분기 추적 불가

### 기존 db.sql 코드

```sql
CREATE TABLE issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title_ko VARCHAR(300) NOT NULL,
    first_detected_at TIMESTAMPTZ,
    last_detected_at TIMESTAMPTZ,
    ...
    -- 이 이슈가 몇 시 배치에서 만들어진 건지 알 방법이 없음
);
```

### 무엇이 문제인가

스케줄러는 00:00, 01:00, ... 23:00 시간마다 파이프라인을 실행한다.
매 실행마다 새로운 클러스터링 결과(이슈)가 생성된다.

그런데 기존 구조에서는 "이 이슈가 몇 시 배치에서 만들어진 건지" 알 방법이 없다.

**`first_detected_at`으로 구분하면 안 되나?**

`first_detected_at`은 이슈가 처음 감지된 시각이지, 특정 배치 실행과 연결된 개념이 아니다.
같은 이슈가 다음 배치에서도 감지되면 `last_detected_at`이 갱신될 뿐이고,
"3시 배치에서 일본 Top 10" 같은 쿼리를 짜기가 어렵다.

**실제로 필요한 쿼리**

```sql
-- 이런 쿼리가 필요한데 기존 구조로는 답이 없음
"2026-04-30 03:00 배치에서 일본 Top 10 이슈를 가져와라"
"2026-04-30 15:00 배치에서 전 세계 Top 10 이슈를 가져와라"
"일본 이슈가 시간별로 어떻게 변했는지 추이를 보여라"
```

**결론**: 배치 실행을 별도 테이블(`pipeline_runs`)로 관리하고,
`issues`와 `sub_issues`에 `pipeline_run_id` FK를 달아야 한다.

```sql
pipeline_runs
  id, run_at(배치 정시각), status, total_articles

issues.pipeline_run_id → pipeline_runs.id
sub_issues.pipeline_run_id → pipeline_runs.id
```

---

## 변경 사항 최종 요약

| 구분 | 대상 | 기존 | 변경 후 | 이유 |
|------|------|------|---------|------|
| 테이블 추가 | `pipeline_runs` | 없음 | 신규 생성 | 시간별 배치 실행 추적, 시간별 Top 10 쿼리 지원 |
| 컬럼 추가 | `issues.pipeline_run_id` | 없음 | `BIGINT FK → pipeline_runs` | 이슈가 몇 시 배치 결과인지 연결 |
| 컬럼 추가 | `sub_issues.pipeline_run_id` | 없음 | `BIGINT FK → pipeline_runs` | 서브이슈가 몇 시 배치 결과인지 연결 |
| 구조 변경 | `issues.embedding` | `VECTOR(1536)` | `VECTOR(384)` | 파이프라인 모델 차원과 통일 |
| 구조 변경 | `sub_issues.embedding` | `VECTOR(1536)` | `VECTOR(384)` | 파이프라인 모델 차원과 통일 |
| 컬럼 추가 | `articles.issue_id` | 없음 | `UUID FK → issues` | 1차 클러스터링 결과를 기사에 직접 연결 |
| 인덱스 추가 | `idx_articles_issue_id` | 없음 | `ON articles(issue_id)` | issue_id 기준 조회 최적화 |
| 초기 데이터 | `countries` | 없음 | 4개국 INSERT | `issues.representative_country_id` FK 오류 방지 |
| 초기 데이터 | `news_sources` | 없음 | 4개 출처 INSERT | `articles.source_id` FK 오류 방지 |

---

## 변경하지 않은 것과 그 이유

| 항목 | 유지 이유 |
|------|----------|
| `articles.embedding VECTOR(384)` | 파이프라인 모델과 이미 일치 |
| `issues` + `sub_issues` 2계층 분리 | 1차/2차 클러스터링 구조와 일치 |
| `articles.processing_status` | 파이프라인 단계(RAW → CLUSTERED)를 추적하기에 적합 |
| `UNIQUE (url)` on articles | preprocess의 URL 중복제거와 DB 레벨 보호가 이중으로 일치 |
| `article_countries`, `article_topics` 매핑 테이블 | 현재 파이프라인 MVP 범위 밖이지만 향후 사용 예정이므로 유지 |
