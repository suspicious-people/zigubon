# 2026-05-07 데이터 파이프라인 문제 분석

> 이 문서는 2026-05-07 파이프라인 테스트 중 발견된 문제들을 정리한 것이다.
> 각 문제마다 "무슨 일이 일어났는지", "왜 그런지", "어떻게 고쳤는지"를 초보자도 이해할 수 있게 설명한다.

---

## 목차

1. [Windows 환경에서 Playwright 수집기 실패](#1-windows-환경에서-playwright-수집기-실패)
2. [국가별 기사 수 부족 시 UMAP 에러](#2-국가별-기사-수-부족-시-umap-에러)
3. [GNews 보강 수집 키워드 언어 불일치](#3-gnews-보강-수집-키워드-언어-불일치-미해결)
4. [countries 테이블에 사우디아라비아 누락](#4-countries-테이블에-사우디아라비아-누락)
5. [article_update_data 누적 집계 오류](#5-article_update_data-누적-집계-오류)

---

## 1. Windows 환경에서 Playwright 수집기 실패

### 무슨 일이 일어났나

파이프라인을 돌렸더니 한국, 일본, 미국 기사가 **0건** 수집됐다.
아랍만 744건 들어왔다.

로그에는 이렇게만 찍혔다:
```
[collect] 브라우저 실행 단계 실패:
```
에러 메시지가 아예 비어있어서 뭐가 문제인지 바로 알기 어려웠다.

### 왜 그런가

**배경 지식: 이벤트 루프란?**

Python의 `asyncio`는 비동기 작업을 처리하기 위해 "이벤트 루프"라는 것을 사용한다.
Windows와 Linux/Mac에서 이 이벤트 루프의 종류가 다르다.

| 운영체제 | 기본 이벤트 루프 | subprocess 지원 |
|----------|-----------------|----------------|
| Windows  | SelectorEventLoop | 불가 |
| Linux/Mac | SelectorEventLoop | 가능 |
| Windows (ProactorEventLoop) | ProactorEventLoop | 가능 |

**Playwright가 왜 영향을 받는가?**

Playwright는 Chromium 브라우저를 실행할 때 내부적으로 `asyncio.create_subprocess_exec`를 호출한다.
이 함수는 subprocess(자식 프로세스)를 생성하는데, Windows의 기본 이벤트 루프인 `SelectorEventLoop`는 이것을 지원하지 않는다.

실제 에러 traceback:
```
File "playwright/_impl/_transport.py", line 120, in connect
    self._proc = await asyncio.create_subprocess_exec(...)
File "asyncio/subprocess.py", line 224, in create_subprocess_exec
    transport, protocol = await loop.subprocess_exec(...)
File "asyncio/base_events.py", line 528, in _make_subprocess_transport
    raise NotImplementedError   ← 여기서 터짐
```

`NotImplementedError()`는 메시지가 없는 예외라서 `str(e)`가 빈 문자열이 된다.
그래서 로그에 `[collect] 브라우저 실행 단계 실패: ` 뒤가 비어있었던 것이다.

**왜 main.py에서 설정해도 안 됐는가?**

처음에 `main.py` 최상단에 이렇게 추가했다:
```python
# main.py (효과 없음)
import sys, asyncio
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
```

하지만 이게 동작하지 않았다. 이유는 실행 순서 때문이다:

```
uvicorn 실행
  → 1단계: 이벤트 루프 생성 (SelectorEventLoop)  ← 이미 여기서 결정됨
  → 2단계: app.main 모듈 import
      → asyncio.set_event_loop_policy(ProactorEventLoop)  ← 너무 늦음!
  → 3단계: 요청 처리 시작
```

이미 만들어진 이벤트 루프는 policy를 바꿔도 영향을 받지 않는다.
자동차 엔진이 켜진 뒤에 연료 종류를 바꾸려는 것과 같다.

**reload=True도 문제**

`--reload` 옵션을 쓰면 uvicorn이 파일 변경 감지를 위해 `multiprocessing.get_context("spawn")`으로
별도 자식 프로세스를 생성한다. 이 자식 프로세스는 `start.py`를 통하지 않고
직접 uvicorn을 실행하므로 ProactorEventLoop 설정이 전달되지 않는다.

### 어떻게 해결했나

`start.py`라는 래퍼 스크립트를 새로 만들었다.
`uvicorn.run()`을 호출하기 **전에** ProactorEventLoop 정책을 설정하는 것이 핵심이다.

```python
# start.py
import sys
import asyncio

# uvicorn.run() 호출 전에 정책 설정 → 이후 생성되는 루프가 ProactorEventLoop가 됨
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

import uvicorn

if __name__ == "__main__":
    import os
    port = int(os.environ.get("AI_SERVICE_PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)  # reload=False 필수
```

실행 순서가 이렇게 바뀐다:
```
python start.py 실행
  → 1단계: ProactorEventLoop 정책 설정  ← 먼저!
  → 2단계: uvicorn.run() 호출
      → 이벤트 루프 생성 (ProactorEventLoop)  ← 정책이 적용된 상태
  → 3단계: app.main 모듈 import
  → 4단계: Playwright subprocess 생성 성공
```

`run-dev.cmd`도 `uvicorn app.main:app` 대신 `python start.py`로 변경했다.

> 서버 배포 환경(Linux/Docker)은 Windows 문제가 없으므로 Dockerfile은 그대로다.

---

## 2. 국가별 기사 수 부족 시 UMAP 에러

### 무슨 일이 일어났나

한국 기사 353건은 클러스터링이 잘 됐다. Top 10 이슈까지 뽑혔다.
그런데 아랍 기사가 DB에 RAW 상태로 4건밖에 없었고, 여기서 파이프라인 전체가 터졌다.

```
[cluster] 아랍(ar/ar) 분석 시작: 4건
Cannot use scipy.linalg.eigh for sparse A with k >= N.
[pipeline] 실패 — pipeline_run_id=5 (38분 28초)
```

더 황당한 건 **한국 결과도 저장이 안 됐다**. 38분 동안 한 작업이 전부 사라졌다.

### 왜 그런가

**UMAP이 뭔가?**

UMAP은 수백 차원의 임베딩 벡터를 2~5차원으로 압축하는 알고리즘이다.
클러스터링 전에 데이터를 압축해서 HDBSCAN이 군집을 더 잘 찾게 해준다.

UMAP은 각 데이터 포인트 주변의 이웃(`n_neighbors`)을 찾아서 작동한다.
현재 설정:
```python
umap_model = UMAP(n_neighbors=15, ...)
```

즉, 각 기사 주변에서 15개의 이웃을 찾겠다는 뜻이다.
**데이터가 15개보다 적으면 이웃을 15개 못 찾으니 수학적으로 불가능하다.**

아랍 기사 4건으로 `n_neighbors=15`를 실행하려 하니:
```
k(=15) >= N(=4)  → 불가능 → 에러
```

**왜 한국 결과도 날아갔나?**

클러스터링 코드의 실행 흐름을 보면:

```python
# clustering_service.py

# 1. 모든 국가를 한꺼번에 1차 클러스터링
cluster_output = build_issue_clusters(grouped_articles, embeddings_dict)
#                ↑ 여기서 KR, JP, AR, EN 전부 실행
#                  AR에서 에러 → 예외 발생 → 아래 코드 실행 안 됨

# 2. DB 저장 (위에서 에러나면 여기 도달 못함)
try:
    with conn.cursor() as cur:
        for country_code, data in cluster_output.items():
            # KR 이슈 저장...
            conn.commit()  ← 여기까지 못 옴
except Exception as e:
    conn.rollback()  ← 에러 발생 시 rollback
    raise e
```

AR에서 에러가 나면 예외가 전파되어 `conn.rollback()`이 실행된다.
하지만 rollback 전에 아무것도 commit 한 게 없으니 (DB 저장 코드 자체를 못 탔으니)
한국 결과도 당연히 저장이 안 된 것이다.

**기존 체크가 있었는데 왜 안 막았나?**

`clustering_service.py`에는 이미 이런 코드가 있었다:
```python
# DB 저장 루프 안에 있는 체크 (너무 늦음)
for country_code, data in cluster_output.items():
    if len(grouped_articles[country_code]) < 10:
        continue  ← 이 체크는 이미 UMAP이 실행된 후!
```

이 체크는 DB 저장 단계에서 이루어지는데,
UMAP은 그보다 훨씬 앞인 `build_issue_clusters` 안에서 실행된다.
즉, 체크가 너무 늦어서 에러를 막을 수 없었다.

```
build_issue_clusters 실행  ← UMAP이 여기서 실행됨 (에러 발생)
  ↓
DB 저장 루프
  ↓ 
  if len(...) < 10: continue  ← 이 체크는 여기에 있음 (이미 늦음)
```

### 어떻게 해결했나

`cluster_builder.py`의 `build_issue_clusters` 함수 안에서,
UMAP 실행 **전에** 국가별 기사 수를 체크하도록 추가했다.

```python
# cluster_builder.py - build_issue_clusters 함수 안
for country_code, articles in articles_by_country.items():
    if not articles:
        continue

    texts = [a.clean_text for a in articles]

    # 추가된 체크: UMAP 실행 전에 먼저 확인
    if len(texts) < 20:
        logger.warning("[cluster] %s 기사 수 부족 (%d건) — 최소 20건 필요, 건너뜀",
                       country_name, len(texts))
        continue  ← 20건 미만이면 이 나라는 건너뜀

    # 이 아래부터 UMAP 실행
    model, topics, results = _run_bertopic(texts, embeddings, ...)
```

20건으로 설정한 이유: `n_neighbors=15`에 여유를 둔 값이다 (15 + 5).

이렇게 하면 아랍이 4건이어도 에러 없이 건너뛰고,
한국/일본/미국은 정상 처리 후 DB에 저장된다.

---

## 3. GNews 보강 수집 키워드 언어 불일치 (미해결)

### 무슨 일이 일어났나

GNews 보강 수집 로그:
```
[GNews] '지중해 해수면 상승 경고' 키워드로 추가 보강 수집 시작 (lang: ar, country: SA)
[GNews] '지중해 해수면 상승 경고' 관련 기사 0건 추가 수집 완료
```

실제 GNews API에 날아간 요청 URL:
```
https://gnews.io/api/v4/search
  ?q=%EC%A7%80%EC%A4%91%ED%95%B4+%ED%95%B4%EC%88%98%EB%A9%B4+%EC%83%81%EC%8A%B9+%EA%B2%BD%EA%B3%A0
  &lang=ar
  &country=SA
```

URL 디코딩하면: `q=지중해+해수면+상승+경고&lang=ar&country=SA`

아랍어 뉴스 사이트에서 한국어 "지중해 해수면 상승 경고"를 검색하고 있다.
당연히 0건이다.

### GNews 보강 수집이 뭔가?

파이프라인에서 GNews 보강 수집은 이런 역할을 한다:
1. 1차 클러스터링(BERTopic)으로 ROOT 이슈를 만든다
2. ROOT 이슈에 기사가 50건 미만이면 GNews에서 추가로 관련 기사를 가져와 보강한다
3. 보강된 기사로 2차 클러스터링(DBSCAN)을 해서 SUB 이슈를 만든다

즉, 보강 수집이 잘 될수록 SUB 이슈의 품질이 올라간다.
지금은 보강 수집이 전혀 안 되고 있는 것이다.

### 왜 그런가

파이프라인에는 두 가지 이슈 이름이 존재한다.

**① BERTopic 키워드** — 1차 클러스터링 결과
- 기사 원문에서 자동 추출한 단어들
- 원문 언어 그대로 (아랍어면 아랍어, 일본어면 일본어)
- 예: 아랍 이슈 → `السعودية العمل شركة المتحدة وقال`

**② Gemini 이슈 제목** — Gemini가 한국어로 이름을 지어준 것
- 사람이 읽기 좋은 이름
- 항상 한국어
- 예: `"독일 의회 원전 사용 거부"`

문제는 GNews 보강 수집에서 **Gemini 한국어 제목**을 검색 키워드로 사용하는 것이다:

```python
# clustering_service.py:130-137

# Gemini가 생성한 한국어 제목
title = summarized_titles[idx].get('headline', ...)
# title = "독일 의회 원전 사용 거부"  (한국어!)

# 이 한국어 제목을 아랍어 GNews 검색에 사용
if issue_data.article_count < 50:
    fetch_tasks.append(
        gnews_fetcher.fetch_by_keywords(
            keywords=[title],        # "독일 의회 원전 사용 거부" (한국어)
            lang=country_code,       # "ar" (아랍어 검색)
            country=iso2_code        # "SA"
        )
    )
```

실제로 4개 국가 모두 Gemini 제목이 한국어이므로,
아랍/일본/미국 이슈의 GNews 보강 수집이 전부 0건이 된다.

```
한국 이슈: "1분기 대비 전년 동기 매출" + lang=ko → 한국어 검색 → 결과 있음
아랍 이슈: "독일 의회 원전 사용 거부" + lang=ar → 한국어로 아랍 검색 → 0건
일본 이슈: "AI 기술 동향" + lang=ja → 한국어로 일본 검색 → 0건
미국 이슈: "반도체 수출 규제" + lang=en → 한국어로 영어 검색 → 0건
```

### 어떻게 해결해야 하나 (미적용)

BERTopic이 1차 클러스터링할 때 이미 원문 언어로 키워드를 뽑아놨다.
`issue_data.keywords`에 이 키워드들이 들어있다.

```python
# 현재 (잘못됨)
gnews_fetcher.fetch_by_keywords(
    keywords=[title],           # "독일 의회 원전 사용 거부" (한국어)
    lang=country_code,
    country=iso2_code
)

# 수정안
gnews_fetcher.fetch_by_keywords(
    keywords=issue_data.keywords[:3],  # ["السعودية", "العمل", "شركة"] (아랍어 원문)
    lang=country_code,
    country=iso2_code
)
```

실제 예시로 비교하면:

| 현재 (잘못됨) | 수정 후 |
|--------------|---------|
| `q=독일+의회+원전+사용+거부&lang=ar` | `q=السعودية+العمل+شركة&lang=ar` |
| 결과: 0건 | 결과: 관련 아랍 기사 N건 |

Gemini 제목은 **DB에 저장해서 사용자에게 보여주는 이름**이고,
GNews 검색은 **원문 언어 키워드**를 써야 의미 있는 결과가 나온다.

> 수정 대상 파일: `apps/ai-service/app/clustering/clustering_service.py`
> 담당: 정희님

---

## 4. countries 테이블에 사우디아라비아 누락

### 무슨 일이 일어났나

아랍 이슈들이 DB에 저장은 됐는데 `representative_country_id`가 전부 NULL이었다.
즉, 어느 나라 이슈인지 모르는 상태가 됐다.

```sql
SELECT id, title_ko, representative_country_id FROM issues WHERE issue_type = 'ROOT';

-- 결과
-- id=1  | 한국 이슈 제목  | 1  (KR)
-- id=2  | 아랍 이슈 제목  | NULL  ← 국가 없음
-- id=3  | 아랍 이슈 제목  | NULL  ← 국가 없음
```

### 왜 그런가

아랍 뉴스 수집기는 사우디아라비아(SA) 기준으로 기사를 가져온다:
```python
# arab.py
params = {
    "lang":    "ar",   # 언어: 아랍어
    "country": "sa",   # 국가: 사우디아라비아
}
```

클러스터링 후 이슈를 DB에 저장할 때 국가 ID가 필요한데:
```python
# clustering_service.py
iso2_code = "SA"  # 사우디아라비아
cur.execute("SELECT id FROM countries WHERE iso2 = %s", ("SA",))
res = cur.fetchone()
country_id = res[0] if res else None  # SA가 없으면 None
```

그런데 countries 테이블에 SA가 없었다 (KR, GB, JP, US만 있었음).
그래서 `country_id = None`이 되고, 이슈가 NULL 국가로 저장된 것이다.

추가로 처음에는 countries에 AE(아랍에미리트)가 들어있었는데,
이건 "아랍 = 아랍에미리트"로 혼동해서 잘못 추가된 것이다.
실제 수집 대상은 사우디아라비아(SA)이므로 AE는 맞지 않는다.

### 어떻게 해결했나

팀장님이 develop 브랜치에 Flyway 마이그레이션 파일을 추가해서 해결했다.
`V20260507170000__replace_uae_core_country_with_saudi_arabia.sql`

이 파일이 하는 일:
1. 기존의 AE(아랍에미리트) 삭제
2. SA(사우디아라비아) 추가

Spring Boot 서버를 재시작하면 Flyway가 자동으로 이 파일을 감지해서 실행한다.
현재 countries 테이블: KR, SA, US, JP

---

## 5. article_update_data 누적 집계 오류

### 무슨 일이 일어났나

파이프라인 로그에 국가별 기사 업데이트 건수가 잘못 찍혔다.

실제 로그 예시 (4개국 처리 시):
```
[6단계] [ko] 2차 클러스터링 + DB 저장 완료 — 기사 353건 업데이트   ← KR만 353건이어야 정상
[6단계] [ar] 2차 클러스터링 + DB 저장 완료 — 기사 704건 업데이트   ← AR만 351건이어야 하는데 누적
[6단계] [en] 2차 클러스터링 + DB 저장 완료 — 기사 1050건 업데이트  ← EN만 346건이어야 하는데 누적
[6단계] [ja] 2차 클러스터링 + DB 저장 완료 — 기사 1250건 업데이트  ← JA만 200건이어야 하는데 누적
```

추가로 `pipeline_runs.total_articles`에 저장되는 값도 마지막 호출 시점의 누적값이 들어갔다.

### 왜 그런가

`article_update_data`가 국가 루프 **밖**에 선언되어 있어서 나라를 처리할 때마다 계속 쌓인다.

```python
# 문제가 있는 원래 코드

article_update_data = []  # ← 루프 밖에서 한 번만 초기화

for country_code, data in cluster_output.items():  # KR → AR → EN → JA 반복

    # 이 나라 기사를 추가
    article_update_data.append(...)

    # execute_values: 현재까지 쌓인 모든 나라 기사를 다시 UPDATE
    execute_values(cur, "UPDATE articles ...", article_update_data)

    # pipeline_runs 업데이트: 누적 건수가 들어감
    update_pipeline_status(cur, run_id, len(article_update_data))

    # 로그: 누적 건수가 찍힘
    logger.info("... 기사 %d건 업데이트", len(article_update_data))
```

KR 처리 후 `article_update_data`에 353건이 쌓이고,
AR 처리 시 351건이 추가되어 704건이 된다.
`execute_values`가 KR 기사를 AR 처리 때 또 UPDATE하고, 로그에도 704건으로 찍힌다.

이 때문에 세 가지 문제가 생긴다:

1. **로그 수치가 틀림**: AR 기사 351건 처리했는데 704건으로 찍힘
2. **이미 처리한 기사를 반복 업데이트**: AR 처리 시 KR 기사를 같은 값으로 다시 UPDATE (불필요한 DB 작업)
3. **pipeline_runs.total_articles**: 각 나라 처리할 때마다 누적값이 덮어써짐

### 어떻게 해결했나

두 가지를 분리해서 관리한다.

- `article_update_data` → 루프 안으로 이동하여 **나라마다 초기화** (execute_values와 로그는 국가별)
- `total_article_count` → 루프 밖에서 누적하여 **pipeline_runs에는 전체 합계** 기록

```python
# 수정된 코드

total_article_count = 0  # 전체 합계용 카운터

for country_code, data in cluster_output.items():
    article_update_data = []  # 나라마다 초기화

    # 이 나라 기사만 추가
    article_update_data.append(...)

    # execute_values: 이 나라 기사만 UPDATE
    execute_values(cur, "UPDATE articles ...", article_update_data)

    # 전체 합계에 누적
    total_article_count += len(article_update_data)

    # pipeline_runs: 전체 합계로 업데이트
    update_pipeline_status(cur, run_id, total_article_count)

    # 로그: 이 나라만의 건수
    logger.info("... 기사 %d건 업데이트", len(article_update_data))
```

수정 후 로그와 DB 저장 결과:
```
[6단계] [ko] ... 기사 353건 업데이트   ← KR만
[6단계] [ar] ... 기사 351건 업데이트   ← AR만
[6단계] [en] ... 기사 346건 업데이트   ← EN만
[6단계] [ja] ... 기사 200건 업데이트   ← JA만

pipeline_runs.total_articles = 1250    ← 전체 합계
```

> 수정 파일: `apps/ai-service/app/clustering/clustering_service.py` ✅ 해결

---

## 전체 요약

| # | 문제 | 심각도 | 상태 | 담당 |
|---|------|--------|------|------|
| 1 | Windows Playwright subprocess 에러 | 높음 (수집 불가) | ✅ 해결 | - |
| 2 | 국가별 기사 부족 시 UMAP 에러 | 높음 (파이프라인 전체 실패) | ✅ 해결 | - |
| 3 | GNews 보강 수집 한국어 키워드 | 중간 (보강 수집 0건) | ❌ 미해결 | 정희님 |
| 4 | countries 테이블 SA 누락 | 높음 (아랍 이슈 국가 NULL) | ✅ 해결 | 팀장님 |
| 5 | article_update_data 누적 집계 오류 | 낮음 (로그 수치 오류, 중복 업데이트) | ✅ 해결 | - |
