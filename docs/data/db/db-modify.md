# DB 수정 사항

작성일: 2026-04-30
대상 파일: `docs/data/db/db.sql`

---

## 수정 1. pipeline_runs 테이블 신규 추가

1시간마다 실행되는 클러스터링 배치의 실행 기록 테이블.
"이 이슈는 몇 시 배치에서 생성된 건가"를 추적하기 위해 필요하다.

```sql
CREATE TABLE pipeline_runs (
    id             BIGSERIAL PRIMARY KEY,
    run_at         TIMESTAMPTZ NOT NULL UNIQUE, -- 배치 시작 정시각 (예: 2026-04-30 03:00:00+00)
    status         VARCHAR(20) NOT NULL DEFAULT 'RUNNING'
                   CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED')),
    total_articles INT,                          -- 이번 배치에서 수집된 전체 기사 수
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pipeline_runs_run_at
    ON pipeline_runs (run_at DESC); -- 최신 배치 조회 최적화
```

---

## 수정 2. issues / sub_issues에 pipeline_run_id, country_rank 컬럼 추가

**pipeline_run_id**: 클러스터링 결과(이슈)가 몇 시 배치에서 만들어진 건지 연결한다.

**country_rank**: 해당 배치에서 해당 나라 안의 순위(1~10).
클러스터링 완료 후 미리 계산해서 저장해두면, API에서 매번 정렬 계산 없이 바로 꺼낼 수 있다.
전세계 Top 10은 기준이 미정이므로 일단 보류. 국가별 Top 10만 저장한다.

```sql
ALTER TABLE issues
    ADD COLUMN pipeline_run_id BIGINT REFERENCES pipeline_runs(id) ON DELETE SET NULL;

ALTER TABLE issues
    ADD COLUMN country_rank INT; -- 해당 배치 내 국가별 순위 (1~10, NULL이면 Top 10 밖)

ALTER TABLE sub_issues
    ADD COLUMN pipeline_run_id BIGINT REFERENCES pipeline_runs(id) ON DELETE SET NULL;

CREATE INDEX idx_issues_pipeline_run_id
    ON issues (pipeline_run_id, representative_country_id, country_rank);

CREATE INDEX idx_sub_issues_pipeline_run_id
    ON sub_issues (pipeline_run_id);
```

---

## 수정 3. issues / sub_issues 임베딩 차원 변경

```sql
-- VECTOR(1536) → VECTOR(384)
ALTER TABLE issues
    ALTER COLUMN embedding TYPE VECTOR(384);

ALTER TABLE sub_issues
    ALTER COLUMN embedding TYPE VECTOR(384);
```

---

## 수정 4. articles 테이블에 issue_id 컬럼 추가

```sql
ALTER TABLE articles
    ADD COLUMN issue_id UUID REFERENCES issues(id) ON DELETE SET NULL;

CREATE INDEX idx_articles_issue_id
    ON articles (issue_id);
```

---

## 초기 데이터 삽입 (파이프라인 실행 전 1회)

파이프라인이 기사를 `articles` 테이블에 저장하려면
`news_sources`와 `countries`에 미리 레코드가 있어야 한다.
(`articles.source_id`와 `issues.representative_country_id`가 FK라서 없으면 INSERT 실패)

```sql
-- 4개국 기본 데이터
INSERT INTO countries (iso2, iso3, name_ko, name_en, region_name) VALUES
    ('JP', 'JPN', '일본',   'Japan',          '동아시아'),
    ('SA', 'SAU', '아랍',   'Saudi Arabia',   '중동'),
    ('KR', 'KOR', '한국',   'South Korea',    '동아시아'),
    ('US', 'USA', '미국',   'United States',  '북미')
ON CONFLICT (iso2) DO NOTHING;

-- 4개 뉴스 출처 기본 데이터
INSERT INTO news_sources (name, domain, language_code, ingest_type) VALUES
    ('야후재팬',   'news.yahoo.co.jp',  'ja', 'CRAWLING'),
    ('GNews',      'gnews.io',          'ar', 'API'),
    ('네이버뉴스', 'news.naver.com',    'ko', 'API'),
    ('NYT',        'nytimes.com',       'en', 'API')
ON CONFLICT (domain) DO NOTHING;
```

---

## pipeline_runs / country_rank를 활용한 쿼리 예시

```sql
-- 특정 시간, 특정 국가 Top 10 (country_rank 미리 저장돼있어서 단순 조회)
SELECT i.*
FROM issues i
WHERE i.pipeline_run_id = (
    SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 03:00:00+00'
)
  AND i.representative_country_id = (
    SELECT id FROM countries WHERE iso2 = 'JP'
)
  AND i.country_rank IS NOT NULL
ORDER BY i.country_rank;

-- 가장 최신 배치의 특정 국가 Top 10
SELECT i.*
FROM issues i
JOIN pipeline_runs pr ON i.pipeline_run_id = pr.id
WHERE pr.status = 'COMPLETED'
  AND i.representative_country_id = (SELECT id FROM countries WHERE iso2 = 'JP')
  AND i.country_rank IS NOT NULL
ORDER BY pr.run_at DESC, i.country_rank
LIMIT 10;

-- 특정 국가 이슈의 시간별 순위 변화 추이
SELECT pr.run_at, i.title_ko, i.country_rank, i.article_count
FROM issues i
JOIN pipeline_runs pr ON i.pipeline_run_id = pr.id
WHERE i.representative_country_id = (SELECT id FROM countries WHERE iso2 = 'JP')
  AND i.country_rank IS NOT NULL
ORDER BY pr.run_at DESC, i.country_rank;
```

> **전세계 Top 10은 보류**: 나라 간 비교 기준(단순 기사 수인지, 가중치인지)이 미정.
> 기준 확정 후 `global_rank INT` 컬럼 추가 또는 별도 테이블로 구현 예정.

---

## 수정 후 테이블 관계도

```
pipeline_runs
    │ id
    ├──────────────────────────┐
    │ pipeline_run_id          │ pipeline_run_id
  issues                  sub_issues
    │ id                       │ id
    │ issue_id     sub_issue_id│
    └──────── articles ────────┘
```

---

## 파이프라인이 DB에 저장하는 순서 (참고)

```
0. pipeline_runs INSERT
   (status = 'RUNNING', run_at = 현재 정시각)
        ↓
1. countries, news_sources 초기 데이터 확인 (없으면 INSERT)
        ↓
2. 수집된 Article → articles INSERT
   (processing_status = 'RAW', issue_id = NULL, sub_issue_id = NULL)
        ↓
3. 임베딩 생성 → articles.embedding 업데이트
   (processing_status = 'CLUSTERED')
        ↓
4. 1차 클러스터링 결과 → issues INSERT
   (pipeline_run_id 연결, title_ko = BERTopic 키워드,
    hot_score = article_count, country_rank = 1~10)
        ↓
5. 해당 기사들 → articles.issue_id 업데이트
        ↓
6. 2차 클러스터링 결과 → sub_issues INSERT
   (pipeline_run_id 연결)
        ↓
7. 해당 기사들 → articles.sub_issue_id 업데이트
        ↓
8. pipeline_runs 업데이트
   (status = 'COMPLETED', total_articles = N)
```
