# 데이터 수집 & 클러스터링 파이프라인 구현 계획서

작성일: 2026-04-29
브랜치: `feature/data-collection-my`
대상: `apps/ai-service/`

---

## 0. 이 파이프라인이 왜 필요한가 — 큰 그림부터

우리 서비스는 "지구본을 돌리면서 각 나라의 핫이슈 버블을 본다"는 서비스다.

그런데 생각해보자. 서비스를 켰을 때 버블에 이슈가 표시되려면
**이슈 데이터가 어딘가에 이미 저장되어 있어야 한다.**

이슈 데이터를 만들려면 뉴스 기사가 있어야 하고,
뉴스 기사를 자동으로 분류해서 "지금 가장 핫한 이슈가 뭔지" 알아내야 한다.

사람이 직접 하루에 1,500건의 뉴스를 읽고 "이건 관세 이슈, 이건 금리 이슈"라고
분류한다? 불가능하다. 그래서 이 파이프라인이 필요하다.

```
[파이프라인 전체 흐름]

① 수집         각 나라 뉴스 플랫폼에서 기사를 긁어온다
     ↓
② 전처리       중복 기사, 광고성 짧은 기사를 제거하고 정제한다
     ↓
③ 임베딩       기사 텍스트를 컴퓨터가 비교할 수 있는 숫자 벡터로 변환한다
     ↓
④ 1차 클러스터링   비슷한 기사끼리 자동으로 묶어서 "이슈"를 만든다
     ↓
⑤ 이슈 네이밍     각 이슈 군집에 자연스러운 한국어 이름을 붙인다 (Gemini)
     ↓
⑥ 2차 클러스터링   이슈 내부를 다시 묶어서 세부 키워드를 만든다
     ↓
⑦ DB 저장        결과를 데이터베이스에 넣어서 서비스가 빠르게 꺼낼 수 있게 한다
     ↓
⑧ 스케줄러       이 과정을 1시간마다 자동으로 반복한다
```

이 파이프라인이 1시간마다 돌면,
사용자가 지구본을 클릭할 때 **항상 최신 이슈 버블**이 표시된다.

---

## 1. 목표

4개국(일본·아랍·한국·미국) 뉴스를 수집하여 BERTopic으로 클러스터링한 뒤,
국가별 Top 10 이슈가 뽑히는지 MVP 단계에서 확인한다.

**MVP 범위 (지금 당장 해야 하는 것)**
- 스케줄러 없이 수동 실행으로 결과 확인
- DB 저장 없이 콘솔 출력으로 검증
- 2차 클러스터링은 1차 확인 후 추가

**이후 범위 (1차 확인 후 추가)**
- APScheduler로 1시간 배치 자동화
- Gemini API로 이슈 이름 자동 생성
- PostgreSQL DB 저장 (`articles`, `issue_clusters`, `article_cluster_map`)

---

## 2. 현재 코드베이스 상태

`apps/ai-service/app/` 하위 파일들이 이미 존재하지만 전부 stub(더미) 상태다.
즉 파일은 있지만 안에 실제 코드가 없고, 가짜 데이터를 반환하는 코드만 있다.

| 파일 | 현재 상태 |
|---|---|
| `collection/collector.py` | 샘플 dict 1개 반환 |
| `collection/preprocess.py` | 미구현 |
| `clustering/embedder.py` | 텍스트 길이 기반 3차원 더미 벡터 |
| `clustering/cluster_builder.py` | 샘플 클러스터 1개 반환 |
| `clustering/hierarchy_builder.py` | 루트 하나짜리 dict 반환 |
| `jobs/collect_articles.py` | collect → preprocess 호출만 |
| `jobs/build_issue_clusters.py` | cluster → hierarchy 호출만 |
| `main.py` | FastAPI 앱, 스케줄러 없음 |
| `requirements.txt` | fastapi, uvicorn, redis, psycopg2만 있음 |

이 파일들에 실제 코드를 채우는 것이 이번 작업의 목표다.

---

## 3. 최종 폴더 구조

```
apps/ai-service/app/
│
├── collection/
│   ├── __init__.py
│   ├── models.py             ★ 새로 추가 — Article Pydantic 모델 (공통 스키마)
│   ├── collector.py          ← 4개국 수집 오케스트레이터 (stub → 채우기)
│   ├── preprocess.py         ← 데이터 정제 + clean_text 생성 (stub → 채우기)
│   └── sources/              ★ 새로 추가
│       ├── __init__.py
│       ├── japan.py          ← 야후재팬 Playwright 크롤링 (서미영)
│       ├── arab.py           ← GNews API (서미영)
│       ├── korea.py          ← 네이버 뉴스 API (한정희)
│       └── usa.py            ← NYT API (한정희)
│
├── clustering/
│   ├── __init__.py
│   ├── embedder.py           ← sentence-transformers 임베딩 (stub → 채우기)
│   ├── cluster_builder.py    ← BERTopic 1차 클러스터링 (stub → 채우기)
│   └── hierarchy_builder.py  ← BERTopic 2차 클러스터링 (stub → 채우기)
│
├── jobs/
│   ├── __init__.py
│   ├── collect_articles.py   ← 수집 job (수정)
│   ├── build_issue_clusters.py ← 클러스터링 job (수정)
│   └── scheduler.py          ★ 새로 추가 (APScheduler, MVP 이후 활성화)
│
├── core/
│   └── config.py             ← API 키 4개 추가 (기존 파일 수정)
│
├── main.py                   ← lifespan에 scheduler 연결 (기존 파일 수정)
└── requirements.txt          ← 라이브러리 추가 (기존 파일 수정)
```

새로 만드는 것: `collection/models.py`, `collection/sources/` 폴더(파일 4개), `jobs/scheduler.py`
나머지는 전부 기존 파일에 내용을 채운다.

### 왜 이렇게 폴더를 나눴나

**왜 `sources/` 폴더를 따로 만드나**

서미영은 일본·아랍을, 한정희는 한국·미국을 담당한다.
만약 4개국 코드를 `collector.py` 파일 하나에 다 넣으면 어떻게 될까?

서미영이 일본 코드를 수정하는 동시에 한정희가 미국 코드를 수정하면
→ 같은 파일을 동시에 수정 → Git 충돌이 발생한다.

각자 파일을 따로 갖고 있으면
→ `japan.py`는 서미영, `usa.py`는 한정희 → 충돌 없이 병렬 작업 가능

나중에 중국 뉴스를 추가하고 싶으면 `sources/china.py` 파일만 추가하면 된다.
`collector.py`를 수정하는 것 외에 다른 파일을 건드릴 필요가 없다.

**왜 `models.py`가 필요한가**

서미영과 한정희가 각자 수집기를 짠다.
서미영이 날짜 키를 `"published_at"`으로 쓰고,
한정희가 날짜 키를 `"publishedAt"`으로 썼다면?
나중에 두 데이터를 합칠 때 에러가 난다.

`models.py`에 "기사 데이터는 반드시 이 형태여야 한다"는 약속을 코드로 써두면,
서미영이 틀린 형태로 반환하는 순간 즉시 에러가 나서 미리 잡을 수 있다.

**왜 `jobs/`가 따로 있나**

`collection/`은 "어떻게 수집하는가"를 담당하고,
`clustering/`은 "어떻게 클러스터링하는가"를 담당한다.
`jobs/`는 "언제, 어떤 순서로 실행하는가"만 담당한다.

이렇게 역할을 나누면 나중에 "수집만 다시 실행하고 싶다", "클러스터링 파라미터만 바꿔서 재실행하고 싶다"는 경우에 독립적으로 실행할 수 있다.

---

## 4. 핵심 설계 원칙 3가지

이전 계획 대비 수정된 핵심 사항이다.

---

### 원칙 1. 공통 스키마는 Pydantic 모델

**초보자를 위한 설명 — dict vs Pydantic 모델이 뭔 차이인가**

Python에서 데이터를 담는 방법은 크게 두 가지다.

```python
# 방법 1: dict (사전형)
article = {
    "title": "트럼프 관세 협상",
    "content": "미국이 한국에...",
    "published_at": "2026-04-29",
}

# 방법 2: Pydantic BaseModel
from pydantic import BaseModel
from datetime import datetime

class Article(BaseModel):
    title: str
    content: str
    published_at: datetime

article = Article(
    title="트럼프 관세 협상",
    content="미국이 한국에...",
    published_at="2026-04-29",  # 자동으로 datetime 객체로 변환
)
```

**dict의 문제점**

```python
# 오타를 써도 실행 전까지 아무도 모른다
article["titile"]      # 오타 → 실행 중에 KeyError 발생
article["publishedAt"] # 한정희가 이렇게 썼고 서미영은 "published_at"으로 썼다면?
                       # 합칠 때 터진다
```

**Pydantic 모델의 장점**

```python
# 오타 → IDE가 즉시 빨간 줄로 표시
article.titile      # IDE: "Article에 titile 필드 없음"
article.published_at # datetime 타입 보장, str이 들어와도 자동 변환
```

팀원 4명이 각자 수집기를 짤 때 Pydantic 모델을 쓰면
"어떤 필드가 있어야 하는지"가 코드에 명시되어 있어서
서로 다른 형태로 짜는 실수를 예방할 수 있다.

FastAPI 자체가 Pydantic 위에 만들어진 프레임워크라서,
FastAPI 기반 프로젝트에서 Pydantic을 안 쓰는 건 반쪽짜리 사용이다.

---

### 원칙 2. 모든 수집기는 async

**초보자를 위한 설명 — sync와 async의 차이**

```
sync(동기) 방식:
카페에서 커피를 주문하고
커피가 나올 때까지 그 자리에 서서 기다린다
커피 받은 후에야 다음 손님 주문을 받는다

async(비동기) 방식:
카페에서 커피를 주문하고
진동벨을 받고 자리에 앉는다
커피 기다리는 동안 다른 손님 주문도 받는다
진동벨이 울리면 커피를 받으러 간다
```

뉴스 수집도 마찬가지다.
야후재팬 기사 URL에 요청을 보내면 응답이 올 때까지 기다리는 시간이 있다.
sync 방식이면 그 기다리는 시간 동안 아무것도 못 한다.
async 방식이면 그 시간에 다른 기사 요청을 보내거나 다른 작업을 할 수 있다.

**왜 모든 수집기를 async로 통일해야 하나**

Playwright(야후재팬 크롤링 도구)는 async 기반이다.
그래서 일본 수집기(`japan.py`)는 `async def`로 작성해야 한다.

문제는 FastAPI 서버도 내부적으로 asyncio(비동기 프레임워크)로 돌아간다.
이미 asyncio가 돌아가는 상황에서 `asyncio.run()`을 호출하면

```
RuntimeError: This event loop is already running
```

이 에러가 난다. Stack Overflow에 "asyncio.run in FastAPI"를 검색하면 이 에러에 대한 질문이 수백 개다.

해결책은 모든 수집기를 `async def`로 통일하고 `await`로 호출하는 것이다.
그러면 asyncio.run()을 쓸 필요 자체가 없어진다.

```python
# 나쁜 예 — FastAPI 안에서 충돌
japan = asyncio.run(fetch_japan_articles())  # ← 에러 발생

# 좋은 예 — await로 통일
japan = await fetch_japan_articles()
arab  = await fetch_arab_articles()
korea = await fetch_korea_articles()
usa   = await fetch_usa_articles()
```

**왜 httpx를 requests 대신 쓰나**

`requests` 라이브러리는 sync(동기) 전용이다.
async 함수 안에서 `requests.get()`을 쓰면 전체 서버가 그 요청이 끝날 때까지 멈춰버린다.
`httpx`는 `requests`와 거의 동일한 사용법이면서 async를 지원하는 라이브러리다.
FastAPI 공식 문서에서도 httpx를 표준 HTTP 클라이언트로 제시한다.

---

### 원칙 3. collect job과 cluster job은 완전히 독립

**초보자를 위한 설명 — 왜 cluster가 collect를 내부에서 호출하면 안 되나**

```python
# 나쁜 설계
def run_cluster():
    articles = collect_run()    # ← 수집을 클러스터링 내부에서 호출
    cluster(articles)
```

이렇게 하면 스케줄러에서 collect job과 cluster job을 둘 다 등록할 때:

```
[스케줄러]
1시간마다 → collect_run() 실행     → 수집 1번
1시간마다 → run_cluster() 실행     → 내부에서 collect_run() 또 호출 → 수집 또 1번
```

수집이 두 번 일어난다. GNews API는 하루 100건 한도인데
두 번 호출하면 200건을 쓰게 된다.

또한 "클러스터링 파라미터만 바꿔서 같은 데이터로 재실행"이 불가능하다.
cluster job을 실행하면 무조건 수집부터 다시 시작한다.

```python
# 좋은 설계 — collect와 cluster가 완전히 독립
async def run_collect():
    return articles              # 수집 결과를 반환만 함

async def run_cluster(articles): # 데이터를 인자로 받음
    cluster(articles)

# 스케줄러에서
articles = await run_collect()   # 1단계: 수집 1번
await run_cluster(articles)      # 2단계: 수집 결과를 넘겨줌
```

이렇게 하면 수집은 정확히 1번만 실행된다.
클러스터링만 재실행하고 싶으면 `run_cluster(articles)`만 따로 호출하면 된다.

---

## 5. 파이프라인 각 단계 상세 설명

### STEP 1. 수집 — 왜 이걸 해야 하나

**한 줄 요약**: 서비스에 표시할 뉴스 기사(원재료)를 가져오는 단계다.

서비스가 "지금 일본에서 핫한 이슈"를 보여주려면
지금 일본 뉴스 기사들이 있어야 한다.
야후재팬, 네이버, NYT, GNews에서 기사를 가져오는 것이 이 단계의 역할이다.

1시간마다 새로 수집하는 이유는
뉴스는 계속 새로 나오기 때문이다.
어제 수집한 기사로 "지금 핫이슈"를 판단하면 잘못된 결과가 나온다.

**각 소스를 선택한 이유**

| 나라 | 소스 | 이유 |
|---|---|---|
| 일본 | 야후재팬 | 일본 뉴스 점유율 1위. 공식 API 없어서 크롤링. |
| 아랍 | GNews API | 알자지라는 크롤링 차단. GNews가 아랍어 뉴스 합법 제공. |
| 한국 | 네이버 뉴스 API | 한국 뉴스 점유율 1위. 공식 API 무료 제공. |
| 미국 | NYT API | 기사 품질 높고 무료 API 제공. 메타데이터(섹션, 주제어) 포함. |

**왜 야후재팬에 Playwright가 필요한가**

야후재팬 뉴스 목록 페이지는 JavaScript로 동적 로딩된다.
`requests.get(url)`로 가져오면 JavaScript가 실행되지 않아서 빈 HTML이 온다.
Playwright는 실제 Chrome 브라우저를 실행해서 JavaScript까지 돌린 결과를 가져온다.
본문 페이지는 서버에서 완성된 HTML을 주기 때문에 requests로 가져올 수 있다.
(목록 = Playwright, 본문 = requests로 분리하는 이유가 이것)

**왜 0.3초 대기를 넣나**

기사 하나를 가져올 때마다 0.3초 기다리는 이유는
야후재팬 서버에 과도한 요청을 보내지 않기 위해서다.
너무 빠르게 많은 요청을 보내면 IP가 차단된다.
실제로 크롤러에서 `time.sleep()`을 넣는 것은 업계 표준 관행이다.

---

### STEP 2. 전처리 — 왜 이걸 해야 하나

**한 줄 요약**: 수집한 원재료에서 쓸 수 없는 것들을 제거하고 정제하는 단계다.

요리 전에 재료를 다듬는 것과 같다.
썩은 재료를 버리고, 중복 재료를 하나로 합치고, 요리에 맞게 손질한다.

**왜 URL 기준 중복 제거를 해야 하나**

야후재팬 카테고리가 8개인데, 같은 기사가 여러 카테고리에 동시에 올라오는 경우가 있다.
"트럼프 관세" 기사가 "국내" 카테고리와 "경제" 카테고리에 모두 뜰 수 있다.
같은 기사를 두 번 클러스터링에 넣으면 그 이슈의 기사 수가 실제보다 부풀려진다.
기사 수가 많을수록 핫한 이슈로 판단하는데, 중복 기사가 있으면 잘못된 판단이 나온다.

URL은 기사마다 고유하다. 같은 URL이 두 번 나오면 같은 기사다.

**왜 본문 100자 이하 기사를 제거하나**

본문이 거의 없는 기사들이 있다.
- 동영상 기사: 영상 링크만 있고 글이 없음
- 광고성 기사: 제목만 있고 본문 없음
- 사진 기사: 이미지 설명 몇 글자뿐

이런 기사들을 클러스터링에 넣으면 내용이 없으니 엉뚱한 클러스터에 배치된다.
클러스터링 품질을 높이려면 의미 있는 내용이 있는 기사만 써야 한다.

**왜 clean_text를 만드나**

BERTopic(클러스터링 도구)에 넣을 최종 텍스트를 만드는 과정이다.
기사의 제목과 본문을 합쳐서 하나의 문자열로 만든다.

```
제목: "트럼프, 한국에 25% 관세 부과 검토"
본문: "미국 정부는 오늘 한국산 자동차에..."
→ clean_text: "트럼프, 한국에 25% 관세 부과 검토 미국 정부는 오늘 한국산 자동차에..."
```

제목만 쓰면 정보가 부족하고, 본문만 쓰면 제목의 핵심 키워드를 놓친다.
합치면 더 풍부한 정보로 클러스터링을 할 수 있다.

---

### STEP 3. 임베딩 — 왜 이걸 해야 하나

**한 줄 요약**: 기사 텍스트를 컴퓨터가 "비슷하다/다르다"를 판단할 수 있는 숫자 형태로 변환한다.

**초보자를 위한 비유**

사람은 "트럼프 관세"와 "미국 관세 협상"이 비슷한 내용이라는 걸 읽으면 안다.
하지만 컴퓨터는 텍스트를 직접 비교하지 못한다.

지도를 생각해보자.
"서울"과 "부산"이 얼마나 가까운지 알려면 지도에서 두 도시의 좌표(위도·경도)를 봐야 한다.
좌표라는 숫자가 있어야 거리를 계산할 수 있다.

임베딩도 마찬가지다.
기사를 384개의 숫자로 이루어진 벡터(좌표)로 변환하면,
두 기사의 벡터 간 거리가 가까울수록 비슷한 내용의 기사다.

```
"트럼프 관세"       → [0.23, 0.87, 0.12, ... (384개 숫자)]
"미국 관세 협상"    → [0.25, 0.85, 0.14, ... (384개 숫자)]  ← 비슷한 벡터
"일본 지진 발생"    → [0.91, 0.23, 0.67, ... (384개 숫자)]  ← 다른 벡터
```

이 벡터들의 거리를 보면 "트럼프 관세"와 "미국 관세 협상"이 가깝고,
"일본 지진"은 멀다는 것을 컴퓨터가 판단할 수 있다.

**왜 paraphrase-multilingual-MiniLM-L12-v2 모델을 쓰나**

우리 기사는 일본어, 아랍어, 한국어, 영어로 되어 있다.
한국어 전용 모델을 쓰면 일본어 기사를 이해 못 한다.
이 모델은 50개 이상의 언어를 하나의 공통 벡터 공간에 매핑해서
"같은 의미면 언어가 달라도 비슷한 벡터를 만든다."

예를 들어 한국어 "트럼프 관세"와 일본어 "トランプ関税"가
비슷한 벡터값을 갖게 된다. 다국어 서비스에 필수적인 모델이다.

속도와 품질의 균형도 좋다.
더 큰 모델은 품질이 조금 높지만 속도가 4배 느리다.
CPU 환경에서 1,500건을 처리해야 하므로 이 모델이 현실적이다.

**왜 모델을 한 번만 로드하나**

임베딩 모델을 불러오는 것(약 400MB 파일 읽기)은 시간이 걸린다.
매번 `embed_documents()`를 호출할 때마다 모델을 새로 불러오면
1시간 배치마다 수십 초를 낭비한다.
프로그램 시작 시 한 번만 불러오고 계속 재사용하면 이 낭비가 없어진다.
이것을 Singleton 패턴이라고 부른다.

---

### STEP 4. 1차 클러스터링 — 왜 이걸 해야 하나

**한 줄 요약**: 비슷한 기사끼리 자동으로 묶어서 "이슈"를 만들고, 기사가 많이 몰린 이슈가 더 핫한 이슈다.

**초보자를 위한 비유**

도서관에 책 1,500권이 쏟아졌다고 생각해보자.
사람이 하나하나 읽고 "이건 경제 책, 이건 정치 책" 분류하는 건 불가능하다.
BERTopic은 비슷한 내용의 책(기사)끼리 자동으로 모아주는 도구다.

```
[클러스터링 결과 예시]
클러스터 1 (50건): 트럼프 관세 협상 관련 기사들
클러스터 2 (30건): 금리 인하 관련 기사들
클러스터 3 (25건): AI 규제 관련 기사들
...
클러스터 10 (8건): 환경 정책 관련 기사들
```

**왜 기사 수 = 핫이슈인가**

트럼프 관세 이슈에 대해 50건의 기사가 나왔다는 건
50개 언론사가 이 이슈를 중요하게 다루고 있다는 의미다.
8건밖에 없는 환경 정책보다 훨씬 더 많이 보도되고 있으므로 더 핫한 이슈다.
군집 크기(기사 수)로 핫이슈를 판단하는 것이 이 서비스의 핵심 아이디어다.

**왜 나라별로 따로 클러스터링하나**

일본 기사와 한국 기사를 섞어서 클러스터링하면 어떻게 될까?

일본어 기사와 한국어 기사의 임베딩 벡터 분포가 다르다.
같은 "트럼프 관세" 이슈여도 일본어로 쓴 것과 한국어로 쓴 것의 벡터가
완전히 겹치지 않을 수 있다.
섞으면 "일본어+한국어 혼합 이슈"가 나와서 나라별 이슈 구분이 안 된다.

BERTopic 공식 문서에서도 "다국어 데이터는 언어별로 분리해서 실행하라"고 권고한다.

**왜 Top 10인가**

지구본에서 나라를 클릭하면 버블 10개가 뜨는 서비스 기획에 맞춘 것이다.
클러스터가 10개 이상 나와도 상위 10개만 보여주면 된다.

**왜 UMAP과 HDBSCAN을 쓰나**

BERTopic 내부에서 쓰는 두 알고리즘이다.

- UMAP: 384차원 벡터를 5차원으로 압축한다.
  384차원은 너무 고차원이라 직접 클러스터링하면 계산이 비효율적이다.
  의미 있는 정보를 유지하면서 차원을 줄여서 클러스터링을 빠르게 한다.

- HDBSCAN: 압축된 벡터에서 실제로 군집을 찾는 알고리즘이다.
  K-Means와 달리 군집 수를 미리 지정하지 않아도 된다.
  이슈가 몇 개인지 미리 알 수 없기 때문에 자동으로 결정해주는 이 방식이 맞다.

---

### STEP 5. 이슈 네이밍 — 왜 이걸 해야 하나

**한 줄 요약**: BERTopic이 뽑아주는 단어 나열을 서비스에 표시할 수 있는 자연스러운 이름으로 바꾼다.

**BERTopic이 실제로 주는 결과**

BERTopic은 클러스터를 대표하는 키워드를 단어 나열 형태로 준다.

```
일본 1위 클러스터: トランプ 関税 協議 貿易 米国
한국 1위 클러스터: 트럼프 관세 협상 무역 경제
```

이걸 지구본 버블에 그대로 표시하면 어색하다.

**서비스가 기대하는 이슈 이름**

```
"트럼프 관세 협상"
"한미 금리 영향"
"AI 규제 논의"
```

자연스러운 한국어 문장 형태다.

**어떻게 변환하나**

Gemini API에 이런 요청을 보낸다.

```
"다음 키워드들이 대표하는 뉴스 이슈의 이름을 한국어로 3~6글자로 지어줘:
 トランプ 関税 協議 貿易 米国"

→ Gemini 응답: "트럼프 관세 협상"
```

service_flow.md에 "BERTopic 키워드 기반 + Gemini API 네이밍"으로 명시되어 있다.
이 단계가 없으면 서비스 버블에 표시할 이름이 없다.

**MVP에서는?**

MVP 단계에서는 Gemini 호출 없이 BERTopic 키워드를 그대로 쓴다.
"클러스터링이 제대로 뽑히는지"를 먼저 확인하고,
이슈 이름이 어색하게 나오는 건 이후 단계에서 Gemini를 붙여서 해결한다.

---

### STEP 6. 2차 클러스터링 — 왜 이걸 해야 하나

**한 줄 요약**: 1차에서 "트럼프 관세"로 묶인 이슈를 다시 세분화해서, 줌인 시 세부 버블을 보여준다.

**서비스 플로우와 연결**

서비스 2-1단계에서:
"트럼프 관세" 버블을 줌인하면 → "반도체 관세", "자동차 관세", "한미 협상" 세부 버블이 나온다.

이 세부 버블을 만드는 것이 2차 클러스터링이다.

**어떻게 하나**

1차 클러스터링에서 "트럼프 관세" 이슈에 속한 기사가 50건이라면,
그 50건만 꺼내서 다시 BERTopic을 돌린다.

```
1차 "트럼프 관세" 클러스터 (50건)
         ↓
50건만 다시 BERTopic 클러스터링
         ↓
세부 클러스터 A (20건): 반도체 관세 관련
세부 클러스터 B (15건): 자동차 관세 관련
세부 클러스터 C (12건): 한미 협상 관련
```

**왜 MVP에서는 비워두나**

2차 클러스터링을 제대로 하려면 1차 클러스터링이 제대로 나와야 한다.
1차도 안 된 상태에서 2차까지 넣으면 디버깅이 어렵다.
MVP에서는 1차만 확인하고, 잘 나오면 2차를 추가한다.

---

### STEP 7. DB 저장 — 왜 이걸 해야 하나

**한 줄 요약**: 클러스터링 결과를 데이터베이스에 넣어야 사용자가 서비스에 접속할 때 빠르게 이슈를 볼 수 있다.

메모리(RAM)에 있는 데이터는 프로그램을 끄면 사라진다.
사용자가 서비스에 접속할 때마다 클러스터링을 새로 돌릴 수 없다.
(클러스터링 한 번에 수십 분 걸리는데, 사용자가 접속할 때마다 그걸 기다릴 수는 없다.)

미리 클러스터링을 돌려서 결과를 DB에 저장해두면,
사용자가 접속할 때는 DB에서 꺼내서 즉시 보여줄 수 있다.

```
DB 저장 구조:
articles                → 수집된 기사 원문
issue_clusters          → 클러스터 결과
  depth=1               → 1차 이슈 (Top 10)
  depth=2               → 2차 세부 키워드
  parent_id             → 2차 클러스터가 어느 1차 클러스터에 속하는지
article_cluster_map     → 기사-클러스터 매핑 (어느 기사가 어느 이슈에 속하는지)
```

**MVP에서는?**

DB 저장 없이 콘솔 출력으로 "클러스터링이 뽑히나"만 확인한다.
DB 연결은 클러스터링 결과가 제대로 나온 후 추가한다.

---

### STEP 8. 스케줄러 — 왜 이걸 해야 하나

**한 줄 요약**: 수집 → 클러스터링 → DB 저장 사이클을 사람이 수동으로 실행하지 않아도 자동으로 1시간마다 반복한다.

뉴스는 1시간마다 새로 나온다.
사람이 매시간 `python -m app.jobs.build_issue_clusters` 를 치고 있을 수 없다.
APScheduler가 백그라운드에서 알아서 1시간마다 파이프라인을 실행한다.

**왜 APScheduler인가 — Celery보다 단순하다**

Celery는 더 강력하지만 Redis나 RabbitMQ라는 별도 브로커 서버가 필요하고 설정이 복잡하다.
APScheduler는 FastAPI 프로세스 안에서 돌고 별도 서버가 필요 없다.
1시간 간격의 단순한 배치 작업에는 APScheduler로 충분하다.

---

## 6. 공통 데이터 스키마

### `collection/models.py` — 새로 추가

모든 수집기(japan, arab, korea, usa)가 반환해야 하는 데이터 형태를 정의한다.
여기에 정의된 형태와 다르면 즉시 에러가 나서 팀원 간 오해를 막는다.

```python
from __future__ import annotations
from datetime import datetime
from pydantic import BaseModel, field_validator


class Article(BaseModel):
    title:        str       # 기사 제목 (노이즈 제거 후)
    content:      str       # 기사 본문
    url:          str       # 기사 URL — 중복 제거 기준. 기사마다 고유함
    category:     str       # 카테고리 (없으면 "general")
    published_at: datetime  # 발행시각. str이 들어와도 자동으로 datetime 변환
    collected_at: datetime  # 수집시각
    source_name:  str       # 언론사명
    country:      str       # 국가명 한국어 ("일본", "아랍", "한국", "미국")
    country_code: str       # ISO 3166-1 국가코드 ("jp", "sa", "kr", "us")
    lang:         str       # ISO 639-1 언어코드 ("ja", "ar", "ko", "en")
    content_len:  int = 0   # 본문 글자 수. 자동 계산됨
    clean_text:   str = ""  # preprocess 단계에서 채워짐 (title + content)

    @field_validator("content_len", mode="before")
    @classmethod
    def set_content_len(cls, v, info):
        if v == 0 and "content" in info.data:
            return len(info.data["content"])
        return v


class ClusterResult(BaseModel):
    topic_id:        int
    rank:            int         # 1 = 가장 핫한 이슈
    article_count:   int         # 클러스터에 속한 기사 수
    keywords:        str         # BERTopic이 뽑은 대표 키워드
    issue_name:      str = ""    # Gemini가 만든 자연스러운 이슈 이름 (MVP에서는 비어있음)
    article_indices: list[int]   # Article 리스트 내 인덱스
```

**country_code vs lang — 이 둘을 왜 구분하나**

같은 나라여도 언어와 국가코드는 다른 표준을 쓴다.
3D 지구본에서 어느 나라 위에 버블을 표시할지는 `country_code`(국가 식별)로 결정하고,
임베딩 모델이 어떤 언어인지 참고할 때는 `lang`(언어 식별)을 쓴다.

| 나라 | country_code (ISO 3166-1) | lang (ISO 639-1) | 주의사항 |
|---|---|---|---|
| 일본 | `jp` | `ja` | jp ≠ ja |
| 아랍 | `sa` | `ar` | ar은 언어코드, 국가코드 아님 ← 노트북 버그 |
| 한국 | `kr` | `ko` | kr ≠ ko |
| 미국 | `us` | `en` | |

---

## 7. 파일별 구현 코드

---

### 7-1. `collection/sources/japan.py`
**담당: 서미영**

```python
"""
야후재팬 뉴스 수집기
- Playwright(async)로 카테고리 페이지 순회 → URL/제목/언론사/날짜 수집
- requests로 각 URL 접근 → 본문 크롤링 (본문 페이지는 JS 렌더링 불필요)
- 국제(world) 카테고리 제외 (글로벌 이슈가 일본 이슈로 잡히는 문제 방지)
"""
from playwright.async_api import async_playwright
from bs4 import BeautifulSoup
import requests, re, time
from datetime import datetime, timezone

from app.collection.models import Article

YAHOO_CATEGORY_URLS = [
    ("국내",   "https://news.yahoo.co.jp/categories/domestic"),
    ("경제",   "https://news.yahoo.co.jp/categories/business"),
    ("IT",     "https://news.yahoo.co.jp/categories/it"),
    ("과학",   "https://news.yahoo.co.jp/categories/science"),
    ("엔터",   "https://news.yahoo.co.jp/categories/entertainment"),
    ("스포츠", "https://news.yahoo.co.jp/categories/sports"),
    ("라이프", "https://news.yahoo.co.jp/categories/life"),
    ("지역",   "https://news.yahoo.co.jp/categories/local"),
]


async def _fetch_urls(page, url: str, category: str, max_pages: int = 3) -> list[dict]:
    """카테고리 페이지에서 URL + 제목 + 언론사 + 날짜 수집 — 노트북 Cell 9"""
    ...


def _get_article(url: str) -> tuple[str, str]:
    """기사 URL → (본문, 발행시각) — 노트북 Cell 11"""
    ...


async def fetch_japan_articles() -> list[Article]:
    """야후재팬 전 카테고리 수집 후 Article 모델 리스트로 반환"""
    collected_at = datetime.now(timezone.utc)
    articles = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()

        for category, url in YAHOO_CATEGORY_URLS:
            url_rows = await _fetch_urls(page, url, category)
            for row in url_rows:
                content, published_at = _get_article(row["url"])
                time.sleep(0.3)  # 서버 부하 방지 — 없으면 IP 차단될 수 있음
                articles.append(Article(
                    title=row["title"],
                    content=content,
                    url=row["url"],
                    category=category,
                    published_at=published_at or row.get("published_at", collected_at),
                    collected_at=collected_at,
                    source_name=row.get("source_name", ""),
                    country="일본",
                    country_code="jp",  # ISO 3166-1 국가코드
                    lang="ja",          # ISO 639-1 언어코드 (jp 아님)
                ))

        await browser.close()

    return articles
```

---

### 7-2. `collection/sources/arab.py`
**담당: 서미영**

```python
"""
GNews API로 아랍어 뉴스 수집
- 알자지라는 크롤링 금지 → GNews API(합법적 재제공 서비스) 사용
- 무료 플랜: 하루 100건 한도
- lang=ar (아랍어), country=sa (사우디아라비아 기준)
"""
import httpx  # requests 대신 async 지원 HTTP 클라이언트
from datetime import datetime, timezone

from app.collection.models import Article
from app.core.config import settings


async def fetch_arab_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)
    params = {
        "lang":    "ar",
        "country": "sa",
        "max":     100,
        "apikey":  settings.gnews_api_key,
    }

    async with httpx.AsyncClient(timeout=10) as client:
        res = await client.get("https://gnews.io/api/v4/top-headlines", params=params)
        res.raise_for_status()
        data = res.json()

    articles = []
    for item in data.get("articles", []):
        articles.append(Article(
            title=item.get("title", ""),
            content=item.get("content", ""),
            url=item.get("url", ""),
            category="general",
            published_at=item.get("publishedAt", collected_at),
            collected_at=collected_at,
            source_name=item.get("source", {}).get("name", ""),
            country="아랍",
            country_code="sa",  # "ar"은 언어코드임 — 국가코드는 "sa"
            lang="ar",
        ))

    return articles
```

---

### 7-3. `collection/sources/korea.py`
**담당: 한정희**

```python
"""
네이버 뉴스 검색 API로 한국 뉴스 수집
- 5개 카테고리 × 100건 × 3페이지 = 약 1,500건 시도
- 중복 제거 후 약 1,000건 목표
- 주의: API가 description(요약문)만 주므로 content가 짧음 (평균 121자)
"""
import httpx, re
from datetime import datetime, timezone

from app.collection.models import Article
from app.core.config import settings

CATEGORIES = {
    "정치": ["정치", "국회", "대통령", "여당", "야당"],
    "경제": ["경제", "주식", "금리", "환율", "부동산"],
    "사회": ["사회", "사건", "사고", "교육", "환경"],
    "문화": ["문화", "연예", "영화", "음악", "스포츠"],
    "IT":   ["IT", "인공지능", "반도체", "스타트업", "게임"],
}


def _clean_text(text: str) -> str:
    """HTML 태그 및 특수 엔티티 제거"""
    clean_re = re.compile(r'<.*?>|&([a-z0-9]+|#[0-9]{1,6}|#x[0-9a-f]{1,6});')
    return re.sub(clean_re, '', text or "").strip()


async def fetch_korea_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)
    headers = {
        "X-Naver-Client-Id":     settings.naver_client_id,
        "X-Naver-Client-Secret": settings.naver_client_secret,
    }
    articles = []
    seen_urls: set[str] = set()

    async with httpx.AsyncClient(timeout=10, headers=headers) as client:
        for category, keywords in CATEGORIES.items():
            for keyword in keywords:
                for start in range(1, 301, 100):
                    params = {"query": keyword, "display": 100, "start": start, "sort": "date"}
                    res = await client.get(
                        "https://openapi.naver.com/v1/search/news.json", params=params
                    )
                    if res.status_code != 200:
                        continue
                    for item in res.json().get("items", []):
                        url = item.get("originallink") or item.get("link", "")
                        if url in seen_urls:
                            continue
                        seen_urls.add(url)
                        articles.append(Article(
                            title=_clean_text(item.get("title", "")),
                            content=_clean_text(item.get("description", "")),
                            url=url,
                            category=category,
                            published_at=item.get("pubDate", collected_at),
                            collected_at=collected_at,
                            source_name="네이버뉴스",
                            country="한국",
                            country_code="kr",
                            lang="ko",
                        ))

    return articles
```

---

### 7-4. `collection/sources/usa.py`
**담당: 한정희**

```python
"""
NYT Article Search API로 미국 뉴스 수집
- 10페이지 × 10건 = 100건 목표
- sort=newest, 최신 기사 중심
"""
import httpx, asyncio
from datetime import datetime, timezone

from app.collection.models import Article
from app.core.config import settings


async def fetch_usa_articles() -> list[Article]:
    collected_at = datetime.now(timezone.utc)
    articles = []

    async with httpx.AsyncClient(timeout=10) as client:
        for page in range(10):
            params = {
                "q":       "USA",
                "sort":    "newest",
                "page":    page,
                "api-key": settings.nyt_api_key,
            }
            res = await client.get(
                "https://api.nytimes.com/svc/search/v2/articlesearch.json",
                params=params,
            )
            if res.status_code != 200:
                continue
            for doc in res.json().get("response", {}).get("docs", []):
                articles.append(Article(
                    title=doc.get("headline", {}).get("main", ""),
                    content=doc.get("abstract", "") or doc.get("snippet", ""),
                    url=doc.get("web_url", ""),
                    category=doc.get("section_name", "general"),
                    published_at=doc.get("pub_date", collected_at),
                    collected_at=collected_at,
                    source_name="NYT",
                    country="미국",
                    country_code="us",
                    lang="en",
                ))
            await asyncio.sleep(0.5)  # NYT API rate limit 방지

    return articles
```

---

### 7-5. `collection/collector.py`
**담당: 공통**

```python
"""
4개국 수집기를 await로 호출해서 하나의 Article 리스트로 합친다.
각 소스가 실패해도 나머지는 계속 실행한다.
asyncio.run() 사용 금지 — FastAPI event loop와 충돌함.
"""
import logging
from app.collection.models import Article
from app.collection.sources.japan import fetch_japan_articles
from app.collection.sources.arab import fetch_arab_articles
from app.collection.sources.korea import fetch_korea_articles
from app.collection.sources.usa import fetch_usa_articles

logger = logging.getLogger("ai_service")


async def collect_articles() -> list[Article]:
    async def _safe(coro, name: str) -> list[Article]:
        try:
            result = await coro
            logger.info("[collect] %s %d건", name, len(result))
            return result
        except Exception as e:
            logger.error("[collect] %s 실패: %s", name, e)
            return []

    # 순차 실행 — Playwright 인스턴스 동시 실행 시 메모리 폭증 방지
    japan = await _safe(fetch_japan_articles(), "일본")
    arab  = await _safe(fetch_arab_articles(),  "아랍")
    korea = await _safe(fetch_korea_articles(), "한국")
    usa   = await _safe(fetch_usa_articles(),   "미국")

    all_articles = japan + arab + korea + usa
    logger.info("[collect] 전체 %d건", len(all_articles))
    return all_articles
```

---

### 7-6. `collection/preprocess.py`
**담당: 공통**

```python
"""
수집된 Article 리스트를 정제하고 BERTopic 입력용 clean_text를 생성한다.
ETL 파이프라인의 Transform 단계.
"""
import logging
from app.collection.models import Article

logger = logging.getLogger("ai_service")


def preprocess_articles(articles: list[Article]) -> list[Article]:
    # 1. URL 기준 중복 제거
    seen: set[str] = set()
    deduped = []
    for a in articles:
        if a.url not in seen:
            seen.add(a.url)
            deduped.append(a)

    before = len(articles)
    deduped_count = len(deduped)

    # 2. 본문 100자 이하 제거 (광고, 동영상, 사진 기사)
    filtered = [a for a in deduped if a.content_len > 100]

    logger.info(
        "[preprocess] %d → 중복제거 %d → 단문제거 %d",
        before, deduped_count, len(filtered),
    )

    # 3. clean_text 생성 (title + content 합치기)
    # Pydantic v2 불변 모델 — 직접 할당 불가, model_copy()로 업데이트
    result = []
    for a in filtered:
        clean = f"{a.title.strip()} {a.content.strip()}".strip()
        result.append(a.model_copy(update={"clean_text": clean}))

    return result


def group_by_country(articles: list[Article]) -> dict[str, list[Article]]:
    """국가코드 기준으로 분리 — 클러스터링은 나라별로 따로 돌리기 때문"""
    groups: dict[str, list[Article]] = {}
    for a in articles:
        groups.setdefault(a.country_code, []).append(a)
    return groups
```

---

### 7-7. `clustering/embedder.py`
**담당: 공통**

```python
"""
paraphrase-multilingual-MiniLM-L12-v2 로 텍스트를 임베딩 벡터로 변환.
모델은 최초 1회 로딩 후 재사용 (Singleton 패턴).
"""
import logging
import numpy as np
from sentence_transformers import SentenceTransformer

logger = logging.getLogger("ai_service")

_MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"
_model: SentenceTransformer | None = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        logger.info("[embedder] 모델 로딩 중 (최초 1회, 약 400MB)...")
        _model = SentenceTransformer(_MODEL_NAME)
        logger.info("[embedder] 모델 로딩 완료")
    return _model


def embed_documents(documents: list[str], batch_size: int = 32) -> np.ndarray:
    """
    texts → (N, 384) float32 ndarray
    각 기사 텍스트를 384차원 벡터로 변환.
    비슷한 내용의 기사는 벡터 간 거리가 가깝다.
    """
    model = _get_model()
    logger.info("[embedder] 임베딩 생성: %d건", len(documents))
    embeddings = model.encode(
        documents,
        batch_size=batch_size,
        show_progress_bar=True,
        convert_to_numpy=True,
    )
    logger.info("[embedder] 완료 — shape: %s", embeddings.shape)
    return embeddings
```

---

### 7-8. `clustering/cluster_builder.py`
**담당: 공통**

```python
"""
BERTopic으로 1차 클러스터링 수행.
나라별로 따로 돌린다 (BERTopic 공식 문서 권고: 다국어 데이터는 언어별 분리).
print 대신 logger 사용 (운영 환경에서 print는 로그 수집 시스템에 잡히지 않음).
"""
import logging
from collections import Counter

import numpy as np
from bertopic import BERTopic
from hdbscan import HDBSCAN
from umap import UMAP

from app.collection.models import Article, ClusterResult

logger = logging.getLogger("ai_service")


def _run_bertopic(
    texts: list[str],
    embeddings: np.ndarray,
    country_name: str,
    min_cluster_size: int = 3,
    top_n: int = 10,
) -> tuple[BERTopic, list[int], list[ClusterResult]]:
    umap_model = UMAP(
        n_components=5,   # 384차원 → 5차원으로 압축
        n_neighbors=15,
        min_dist=0.0,
        metric="cosine",
        random_state=42,  # 실행마다 같은 결과를 얻기 위한 시드값
    )
    hdbscan_model = HDBSCAN(
        min_cluster_size=min_cluster_size,  # 이 수 이상 기사가 있어야 클러스터로 인정
        metric="euclidean",
        cluster_selection_method="eom",
        prediction_data=True,
    )
    topic_model = BERTopic(
        umap_model=umap_model,
        hdbscan_model=hdbscan_model,
        language="multilingual",
        calculate_probabilities=False,
        verbose=False,
    )

    topics, _ = topic_model.fit_transform(texts, embeddings)

    # -1은 어느 클러스터에도 속하지 않는 노이즈 기사 → 제외
    topic_counts = Counter(t for t in topics if t != -1)
    top_topics = topic_counts.most_common(top_n)

    results: list[ClusterResult] = []
    for rank, (topic_id, count) in enumerate(top_topics, start=1):
        topic_info = topic_model.get_topic(topic_id) or []
        keywords = " ".join(word for word, _ in topic_info[:5]) or "unknown"
        indices = [i for i, t in enumerate(topics) if t == topic_id]
        results.append(ClusterResult(
            topic_id=topic_id,
            rank=rank,
            article_count=count,
            keywords=keywords,
            article_indices=indices,
        ))

    logger.info("[cluster] %s Top %d 이슈", country_name, len(results))
    for r in results:
        logger.info("  %d위 (%d건): %s", r.rank, r.article_count, r.keywords)

    return topic_model, topics, results


def build_issue_clusters(
    articles_by_country: dict[str, list[Article]],
) -> dict[str, dict]:
    from app.clustering.embedder import embed_documents

    output: dict[str, dict] = {}

    for country_code, articles in articles_by_country.items():
        if not articles:
            continue

        country_name = articles[0].country
        texts = [a.clean_text for a in articles]
        # 기사 수가 적을수록 min_cluster_size를 낮춰야 클러스터가 나온다
        min_size = 2 if len(texts) < 150 else 3 if len(texts) < 300 else 5

        logger.info("[cluster] %s (%s) 시작: %d건", country_name, country_code, len(texts))
        embeddings = embed_documents(texts)
        model, topics, results = _run_bertopic(texts, embeddings, country_name, min_size)
        output[country_code] = {"model": model, "topics": topics, "results": results}

    return output
```

---

### 7-9. `clustering/hierarchy_builder.py`
**담당: 공통 (MVP 이후 구현)**

```python
"""
1차 클러스터 내 기사를 다시 BERTopic으로 클러스터링.
서비스 플로우의 "버블 줌인 → 세부 키워드" 기능에 해당.
MVP에서는 build_cluster_hierarchy()가 빈 dict를 반환한다.
"""
import logging
import numpy as np
from collections import Counter
from app.collection.models import ClusterResult

logger = logging.getLogger("ai_service")


def build_sub_clusters(
    texts: list[str],
    embeddings: np.ndarray,
    parent: ClusterResult,
) -> list[dict]:
    indices = parent.article_indices
    if len(indices) < 6:
        # 기사가 6건 미만이면 세부 분류 의미 없음
        return []

    sub_texts = [texts[i] for i in indices]
    sub_embeddings = embeddings[indices]

    from bertopic import BERTopic
    from umap import UMAP
    from hdbscan import HDBSCAN

    sub_model = BERTopic(
        umap_model=UMAP(n_components=2, n_neighbors=5, random_state=42),
        hdbscan_model=HDBSCAN(min_cluster_size=2),
        language="multilingual",
        verbose=False,
    )
    sub_topics, _ = sub_model.fit_transform(sub_texts, sub_embeddings)
    topic_counts = Counter(t for t in sub_topics if t != -1)

    results = []
    for sub_topic_id, _ in topic_counts.most_common():
        topic_info = sub_model.get_topic(sub_topic_id) or []
        keywords = " ".join(w for w, _ in topic_info[:5]) or "unknown"
        local_indices = [j for j, t in enumerate(sub_topics) if t == sub_topic_id]
        global_indices = [indices[j] for j in local_indices]
        results.append({
            "parent_topic_id": parent.topic_id,
            "sub_topic_id":    sub_topic_id,
            "keywords":        keywords,
            "article_indices": global_indices,
        })

    return results


def build_cluster_hierarchy(cluster_output: dict[str, dict]) -> dict[str, list[dict]]:
    """MVP: 빈 dict 반환. 1차 확인 후 build_sub_clusters() 호출로 구현."""
    return {}
```

---

### 7-10. `jobs/collect_articles.py`
**담당: 공통**

```python
"""
수집 job — 수집 → 전처리 → 국가별 분리 반환.
cluster job에 데이터를 넘기는 역할만 한다. 클러스터링 코드 없음.
"""
import asyncio
import logging

from app.collection.collector import collect_articles
from app.collection.models import Article
from app.collection.preprocess import preprocess_articles, group_by_country

logger = logging.getLogger("ai_service")


async def run() -> dict[str, list[Article]]:
    logger.info("[job:collect] 시작")
    raw = await collect_articles()
    processed = preprocess_articles(raw)
    by_country = group_by_country(processed)
    for code, articles in by_country.items():
        logger.info("[job:collect] %s: %d건", code, len(articles))
    return by_country


if __name__ == "__main__":
    # 수동 실행으로 수집 결과 확인
    # 실행: python -m app.jobs.collect_articles
    result = asyncio.run(run())
    for code, articles in result.items():
        print(f"{code}: {len(articles)}건 | 샘플: {articles[0].title[:50]}")
```

---

### 7-11. `jobs/build_issue_clusters.py`
**담당: 공통**

```python
"""
클러스터링 job — 인자로 받은 articles_by_country를 클러스터링하고 결과 출력.
collect_articles.py를 top-level에서 import하지 않는다.
이유: cluster job이 collect를 내부 호출하면 스케줄러에서 수집이 두 번 실행됨.
"""
import logging
from app.collection.models import Article
from app.clustering.cluster_builder import build_issue_clusters
from app.clustering.hierarchy_builder import build_cluster_hierarchy

logger = logging.getLogger("ai_service")


async def run(articles_by_country: dict[str, list[Article]]) -> dict[str, dict]:
    logger.info("[job:cluster] 시작")

    cluster_output = build_issue_clusters(articles_by_country)
    hierarchy = build_cluster_hierarchy(cluster_output)  # MVP: 빈 dict

    print("\n" + "=" * 60)
    print("클러스터링 결과 요약")
    print("=" * 60)
    for country_code, output in cluster_output.items():
        results = output.get("results", [])
        country_name = articles_by_country[country_code][0].country
        print(f"\n[{country_name} ({country_code})] Top {len(results)} 이슈")
        for r in results:
            print(f"  {r.rank}위 ({r.article_count}건): {r.keywords}")

    return cluster_output


if __name__ == "__main__":
    # 수동 실행으로 클러스터링 결과 확인
    # 실행: python -m app.jobs.build_issue_clusters
    import asyncio
    from app.jobs.collect_articles import run as collect_run

    async def _main():
        articles = await collect_run()
        await run(articles)

    asyncio.run(_main())
```

---

### 7-12. `jobs/scheduler.py`
**담당: 공통 (MVP 이후 활성화)**

```python
"""
APScheduler로 수집 + 클러스터링을 1시간 간격으로 자동 실행.
_pipeline_job이 async def인 이유:
  AsyncIOScheduler에서 sync 함수를 쓰면 event loop를 블로킹함.
  async def로 써야 비동기적으로 실행됨.
"""
import logging
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from app.jobs.collect_articles import run as collect_run
from app.jobs.build_issue_clusters import run as cluster_run

logger = logging.getLogger("ai_service")
scheduler = AsyncIOScheduler()


async def _pipeline_job() -> None:
    logger.info("[scheduler] 파이프라인 시작")
    try:
        articles = await collect_run()    # 1단계: 수집
        await cluster_run(articles)       # 2단계: 클러스터링 (결과를 인자로 전달)
    except Exception as e:
        logger.error("[scheduler] 파이프라인 실패: %s", e)


def start_scheduler() -> None:
    scheduler.add_job(_pipeline_job, "interval", hours=1, id="pipeline")
    scheduler.start()
    logger.info("[scheduler] 시작됨 (1시간 간격)")


def stop_scheduler() -> None:
    scheduler.shutdown()
```

---

### 7-13. `core/config.py`

```python
# 기존 Settings 클래스에 추가
naver_client_id:     str = os.getenv("NAVER_CLIENT_ID", "")
naver_client_secret: str = os.getenv("NAVER_CLIENT_SECRET", "")
nyt_api_key:         str = os.getenv("NYT_API_KEY", "")
gnews_api_key:       str = os.getenv("GNEWS_API_KEY", "")
```

API 키를 코드에 직접 쓰면 GitLab에 push하는 순간 키가 공개된다.
환경변수로 관리하면 키는 `.env` 파일에만 있고, `.env`는 `.gitignore`에 추가해서 push하지 않는다.

`.env` 파일에 추가 (`.gitignore`에 `.env`가 있는지 반드시 확인):
```
NAVER_CLIENT_ID=여기에_발급받은_키
NAVER_CLIENT_SECRET=여기에_발급받은_키
NYT_API_KEY=여기에_발급받은_키
GNEWS_API_KEY=여기에_발급받은_키
```

---

### 7-14. `main.py`

```python
from contextlib import asynccontextmanager
from app.jobs.scheduler import start_scheduler, stop_scheduler

@asynccontextmanager
async def lifespan(app: FastAPI):
    # MVP 단계에서는 주석 처리 — 1차 확인 끝나면 해제
    # start_scheduler()
    yield
    # stop_scheduler()

app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
```

`@app.on_event("startup")` 대신 `lifespan`을 쓰는 이유:
FastAPI 0.93 이후 on_event가 deprecated(비권장)가 됐다.
lifespan은 startup과 shutdown을 `yield` 전후로 한 곳에서 관리할 수 있어서 더 안전하다.

---

### 7-15. `requirements.txt`

버전을 명시하는 이유: 버전 없이 `pip install bertopic`을 하면
팀원마다 설치되는 버전이 다를 수 있다. 버전을 고정해야 모든 환경에서 동일하게 동작한다.

```
# 기존 (유지)
fastapi==0.116.1
uvicorn[standard]==0.35.0
python-dotenv==1.1.1
redis==6.4.0
psycopg2-binary==2.9.10
httpx==0.28.1

# 추가
bertopic==0.16.4
sentence-transformers==3.4.1
umap-learn==0.5.7
hdbscan==0.8.40
playwright==1.51.0
pandas==2.2.3
numpy==1.26.4
apscheduler==3.10.4
```

설치 후 추가 실행 필요:
```
playwright install chromium
```

---

## 8. MVP 실행 순서

```
Step 1. 라이브러리 설치
        pip install -r requirements.txt
        playwright install chromium

Step 2. .env 파일에 API 키 4개 추가

Step 3. 각자 sources 파일 구현
        서미영 → sources/japan.py, sources/arab.py
        한정희 → sources/korea.py, sources/usa.py

Step 4. 수집 확인 (수동 실행)
        python -m app.jobs.collect_articles
        → 국가별 수집 건수 로그 확인

Step 5. 클러스터링 확인 (수동 실행)
        python -m app.jobs.build_issue_clusters
        → 국가별 Top 10 이슈 키워드 콘솔 출력 확인

Step 6. 이후 단계 (1차 확인 후)
        - Gemini 이슈 네이밍 추가 (ClusterResult.issue_name 채우기)
        - 2차 클러스터링 구현
        - DB 저장 코드 추가
        - main.py의 start_scheduler() 주석 해제
```

---

## 9. 분업 요약

| 파일 | 담당 | 우선순위 |
|---|---|---|
| `collection/models.py` | 공통 | MVP 필수 — 가장 먼저. 이게 없으면 sources 작업 불가 |
| `core/config.py` | 공통 | MVP 필수 — 가장 먼저. API 키 설정 |
| `sources/japan.py` | 서미영 | MVP 필수 |
| `sources/arab.py` | 서미영 | MVP 필수 |
| `sources/korea.py` | 한정희 | MVP 필수 |
| `sources/usa.py` | 한정희 | MVP 필수 |
| `collection/collector.py` | 공통 | MVP 필수 |
| `collection/preprocess.py` | 공통 | MVP 필수 |
| `clustering/embedder.py` | 공통 | MVP 필수 |
| `clustering/cluster_builder.py` | 공통 | MVP 필수 |
| `requirements.txt` | 공통 | MVP 필수 |
| `clustering/hierarchy_builder.py` | 공통 | 1차 확인 후 |
| Gemini 이슈 네이밍 | 공통 | 1차 확인 후 |
| `jobs/scheduler.py` | 공통 | 1차 확인 후 |
| `main.py` (lifespan) | 공통 | 1차 확인 후 |

---

## 10. 알려진 이슈 / 주의사항

| 항목 | 내용 |
|---|---|
| 아랍 country_code 버그 | 노트북에서 `"ar"`로 되어 있으나 `"sa"`로 수정 (`"ar"`은 ISO 639 언어코드) |
| 한국 content 짧음 | 네이버 API가 description(평균 121자)만 줌. 클러스터링 품질이 다른 나라보다 낮을 수 있음 |
| 아랍 100건 한도 | GNews 무료 플랜. `min_cluster_size=2`로 낮춰서 진행 |
| Playwright async | 모든 소스를 `async def`로 통일, `asyncio.run()` 사용 금지 |
| 임베딩 모델 첫 실행 | 최초 다운로드 약 400MB, 시간 걸림 |
| 2차 클러스터링 미구현 | MVP에서 `build_cluster_hierarchy()`가 빈 dict 반환 — 정상 |
| Pydantic frozen 모델 | `clean_text` 업데이트 시 `a.model_copy(update={...})` 사용, 직접 할당 불가 |
| Gemini 네이밍 미구현 | MVP에서 이슈 이름이 BERTopic 키워드 나열로 나옴 — 나중에 Gemini 추가 |

---

## 11. 참고 자료 및 설계 근거 출처

| 결정 | 근거 출처 |
|---|---|
| Pydantic 모델 사용 | FastAPI 공식 문서 / `full-stack-fastapi-template` (GitHub 29k stars) |
| httpx 사용 | FastAPI 공식 문서 Testing 섹션 |
| asyncio.run() 금지 | Python 공식 문서 (docs.python.org/3/library/asyncio-runner.html) |
| job 독립성 원칙 | Apache Airflow 공식 문서 Best Practices |
| sources/ 폴더 분리 | Strategy Pattern (GoF Design Patterns) |
| ETL 단계 분리 | 데이터 엔지니어링 표준 패턴 |
| BERTopic 선택 | BERTopic 공식 문서 + 논문 인용 수 1,000+ |
| 나라별 분리 클러스터링 | BERTopic 공식 문서 "Tips and Tricks" |
| 임베딩 모델 선택 | sbert.net/docs/pretrained_models.html 벤치마크 |
| Singleton 모델 로딩 | Hugging Face 공식 예제 / FastAPI ML 서빙 패턴 |
| 환경변수로 API 키 관리 | The Twelve-Factor App 3번 원칙 (12factor.net) |
| lifespan 사용 | FastAPI 공식 문서 "Lifespan Events" |
| APScheduler 선택 | FastAPI + APScheduler 조합 — 소규모 배치 표준 |
| logger vs print | Python 공식 logging 문서 |
| 버전 핀닝 | Docker reproducible build 원칙 |
