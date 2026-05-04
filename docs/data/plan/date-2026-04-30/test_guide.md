# 파이프라인 테스트 가이드

작성일: 2026-04-30
대상 디렉토리: `apps/ai-service/`

---

## 전체 흐름 한눈에 보기

```
[준비]
  라이브러리 설치 → API 키 발급 → .env 파일 작성
        ↓
[STEP 1] 수집 테스트
  python -m app.jobs.collect_articles
  → 4개국(일본/아랍/한국/미국) N건 수집됐는지 확인
        ↓
[STEP 2] 클러스터링 테스트
  python -m app.jobs.build_issue_clusters
  → 4개국 Top 10 이슈 키워드 콘솔 출력 확인
        ↓
[STEP 3] DB 저장 구현 (S7-5)
  → 클러스터링 결과를 PostgreSQL에 저장
        ↓
[STEP 4] 이슈 네이밍 + 스케줄러 활성화
```

모든 명령은 **`apps/ai-service/` 디렉토리**에서 실행한다.

---

## ⚠️ 현재 DB 저장 여부

> **현재 파이프라인은 DB에 아무것도 저장하지 않는다.**

수집 → 전처리 → 임베딩 → 클러스터링까지의 결과를 **콘솔 출력만** 하고 끝난다.
DB 저장은 STEP 4(S7-5)에서 구현 예정이다.

### 파이프라인 단계별 DB 저장 시점 (S7-5 구현 후)

클러스터링 결과가 충분히 검증된 뒤 아래 순서로 DB에 저장한다.
FK 의존성이 있어 순서를 반드시 지켜야 한다.

```
① pipeline_runs INSERT        status='RUNNING', run_at=현재 정시각
        ↓
② articles INSERT             ON CONFLICT (url) DO NOTHING
                              source_id / country_id FK 매핑 필요
        ↓
③ articles.embedding UPDATE   임베딩 벡터(384차원) 저장
                              processing_status = 'CLUSTERED'
        ↓
④ issues INSERT               pipeline_run_id, country_rank, embedding(384차원)
                              representative_country_id FK 매핑 필요
        ↓
⑤ articles.issue_id UPDATE    1차 클러스터 소속 기사에 issue_id 연결
        ↓
⑥ sub_issues INSERT           2차 클러스터링 활성화 후
   articles.sub_issue_id UPDATE
        ↓
⑦ pipeline_runs UPDATE        status='COMPLETED', total_articles=N
```

> **DB 적용 전 필수**: `docs/data/db/db-modify.sql`을 DB 서버에 먼저 실행해야
> `pipeline_runs`, `issues.country_rank`, `articles.issue_id` 등 신규 컬럼이 생성된다.

---

## 준비 단계

### 1. 라이브러리 설치

```bash
pip install -r requirements.txt
playwright install chromium
```

`playwright install chromium`은 야후재팬 크롤링에 쓰이는 Chrome 브라우저를 다운로드한다.
최초 1회만 하면 된다.

---

### 2. API 키 발급

| 키 이름 | 발급 사이트 | 담당 |
|---------|------------|------|
| `GNEWS_API_KEY` | [gnews.io](https://gnews.io) → 기업용 플랜 체험판 | 서미영 |
| `NYT_API_KEY` | [developer.nytimes.com](https://developer.nytimes.com) → Create App | 한정희 |

> 한국(네이버)은 크롤링 방식이라 API 키 불필요.

---

### 3. .env 파일 작성

`apps/ai-service/` 안에 `.env` 파일을 새로 만들고 아래 내용을 채운다.

```
GNEWS_API_KEY=여기에_발급받은_키
NYT_API_KEY=여기에_발급받은_키
```

한국(네이버)은 크롤링이라 API 키 없어도 된다.

> **주의**: `.env` 파일은 절대 GitLab에 push하면 안 된다.
> `.gitignore`에 `.env`가 있는지 반드시 확인한다.

---

## STEP 1. 수집 테스트

```bash
python -m app.jobs.collect_articles
```

### 이 명령이 하는 일

```
[메모리 안에서만 실행 — DB 저장 없음]

1. japan.py  → 야후재팬 8개 카테고리 크롤링 (Playwright)    ┐
2. arab.py   → GNews API 4개 카테고리 호출 (httpx)          │ list[Article]
3. korea.py  → 네이버 뉴스 카테고리별 크롤링                  │ 메모리에 보관
4. usa.py    → NYT API 호출                                  ┘
        ↓
5. preprocess → URL 중복 제거 + 100자 이하 기사 필터   list[Article] 메모리에 보관
        ↓
6. group_by_country → 나라별로 분리   dict[str, list[Article]] 메모리에 보관
        ↓
7. 콘솔에 결과 출력
```

### 기대 출력

```
2026-04-30 09:00:00 [INFO] [job:collect] 시작
2026-04-30 09:00:00 [INFO] [collect] 일본 230건
2026-04-30 09:00:05 [INFO] [arab] 완료: 300건 (4개 카테고리)
2026-04-30 09:00:06 [INFO] [collect] 한국 N건
2026-04-30 09:00:07 [INFO] [collect] 미국 N건
2026-04-30 09:00:07 [INFO] [preprocess] N → 중복제거 N → 단문제거 N
2026-04-30 09:00:07 [INFO] [job:collect] jp: N건
2026-04-30 09:00:07 [INFO] [job:collect] sa: N건
2026-04-30 09:00:07 [INFO] [job:collect] kr: N건
2026-04-30 09:00:07 [INFO] [job:collect] us: N건

==================================================
수집 결과
==================================================

[jp] N건
  샘플 제목: トランプ大統領、関税引き上げ方針を発表
  본문 길이: 1245자
  언론사:   朝日新聞

[sa] N건 / [kr] N건 / [us] N건 ...
```

### 확인 포인트

| 확인 항목 | 정상 범위 | 문제 시 |
|-----------|----------|---------|
| 일본 수집 건수 | 150건 이상 | 야후재팬 HTML 구조가 바뀌었을 가능성 → japan.py CSS 셀렉터 점검 |
| 아랍 수집 건수 | 카테고리당 50~100건 | API 키 오류 또는 플랜 한도 초과 |
| 일본 평균 본문 | 500자 이상 | `_get_article()` 크롤링 실패 → User-Agent 점검 |
| 아랍 평균 본문 | 1000자 이상 | GNews API 응답 이상 |

### 자주 발생하는 오류

**`playwright._impl._errors.TimeoutError`**
→ 야후재팬 페이지 로딩 시간 초과. 네트워크 상태 확인 후 재실행.

**`httpx.HTTPStatusError: 401`**
→ GNews API 키 오류. `.env` 파일의 `GNEWS_API_KEY` 값 확인.

**`httpx.HTTPStatusError: 429`**
→ GNews 플랜 호출 한도 초과. 플랜 사용량 확인.

---

## STEP 2. 클러스터링 테스트

수집이 정상 확인된 후에 실행한다.

```bash
python -m app.jobs.build_issue_clusters
```

### 이 명령이 하는 일

```
[메모리 안에서만 실행 — DB 저장 없음]

1. collect_articles.run()  → STEP 1과 동일 (수집+전처리)
                             dict[str, list[Article]] 메모리에 보관
        ↓
2. embed_texts()           → 기사 텍스트 → 384차원 벡터
                             ndarray (N, 384) 메모리에 보관
        ↓
3. build_issue_clusters()  → 나라별 BERTopic 클러스터링
                             dict[str, ClusterResult] 메모리에 보관
        ↓
4. 콘솔에 Top 10 이슈 출력  ← 현재 파이프라인 종점
```

### 기대 출력

```
============================================================
클러스터링 결과 요약
============================================================

[일본 (jp)] Top 10 이슈
  1위 (45건): トランプ 関税 協議 貿易 米国
  2위 (30건): 大谷 ホームラン 試合 野球 記録
  3위 (22건): 日銀 金利 政策 経済 円
  4위 (18건): AI 規制 技術 開発 政府
  ...

[아랍 (sa)] Top N 이슈
  1위 (15건): ...
  ...
```

### 처음 실행 시 주의사항

**임베딩 모델 다운로드 (최초 1회, 약 400MB)**

```
[embedder] 모델 로딩 중 (최초 1회, 약 400MB)...
```

인터넷 속도에 따라 수분 걸릴 수 있다. 두 번째 실행부터는 캐시에서 바로 로드된다.

**전체 실행 시간 예상**

| 단계 | 소요 시간 |
|------|----------|
| 야후재팬 크롤링 | 5~10분 (기사 수 × 0.3초) |
| GNews API (4개 카테고리) | 10~20초 |
| 임베딩 (CPU 기준) | 2~5분 |
| BERTopic 클러스터링 | 1~3분 |
| **전체** | **약 10~20분** |

### 확인 포인트

| 확인 항목 | 정상 범위 | 문제 시 |
|-----------|----------|---------|
| 일본 이슈 개수 | 5~10개 | 3개 미만이면 min_cluster_size 낮추기 |
| 이슈 키워드 | 같은 주제 단어들 | 무작위 단어 나열이면 기사 수 부족 |
| 아랍 이슈 개수 | 3~8개 | 2개 미만이면 min_cluster_size 낮추기 |

### 자주 발생하는 오류

**`ValueError: not enough data to cluster`**
→ 기사 수가 너무 적음. 수집 단계부터 다시 확인.

**`RuntimeError: This event loop is already running`**
→ FastAPI 서버가 실행 중인 상태에서 `asyncio.run()` 호출. 서버 끄고 단독 실행.

---

## STEP 3. DB 저장 구현 후 테스트 (S7-5)

클러스터링 결과가 정상으로 확인되면 DB 저장을 구현하고 아래 순서로 검증한다.

### 사전 조건

```bash
# DB 서버에 스키마 변경 적용 (최초 1회)
psql -U {user} -d {dbname} -f docs/data/db/db-modify.sql
```

### 저장 결과 검증 쿼리

```sql
-- 배치 실행 기록 확인
SELECT * FROM pipeline_runs ORDER BY created_at DESC LIMIT 5;

-- 가장 최신 배치의 일본 Top 10 이슈
SELECT title_ko, country_rank, article_count
FROM issues
WHERE pipeline_run_id = (SELECT id FROM pipeline_runs WHERE status = 'COMPLETED' ORDER BY run_at DESC LIMIT 1)
  AND representative_country_id = (SELECT id FROM countries WHERE iso2 = 'JP')
  AND country_rank IS NOT NULL
ORDER BY country_rank;

-- 이슈에 연결된 기사 수 확인
SELECT i.title_ko, COUNT(a.id) AS linked_articles
FROM issues i
JOIN articles a ON a.issue_id = i.id
GROUP BY i.id, i.title_ko
ORDER BY linked_articles DESC;
```

### 확인 포인트

| 확인 항목 | 정상 |
|-----------|------|
| `pipeline_runs.status` | `COMPLETED` |
| `issues.country_rank` | 1~10 값이 채워짐 |
| `articles.issue_id` | NULL이 아닌 기사가 다수 |

---

## STEP 4. 이후 단계

```
1. Gemini 이슈 네이밍 (S7-6)
   issues.title_ko에 자연스러운 한국어 이름 생성
   예: "トランプ 関税 協議 貿易 米国" → "트럼프 관세 협상"

2. 2차 클러스터링 활성화 (S7-4 검증 후)
   hierarchy_builder.py의 build_cluster_hierarchy()에서
   build_sub_clusters() 호출 주석 해제

3. 스케줄러 활성화 (S7-7)
   main.py의 start_scheduler() 주석 해제
   → 1시간마다 수집 + 클러스터링 + DB 저장 자동 실행
```
