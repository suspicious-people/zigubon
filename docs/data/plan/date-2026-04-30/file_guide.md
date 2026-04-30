# 파이프라인 파일 구조 설명서

작성일: 2026-04-30
대상 디렉토리: `apps/ai-service/app/`

---

## 파일 구조 전체 지도

```
apps/ai-service/app/
│
├── collection/                  ← "뉴스 기사를 어떻게 가져오는가"
│   ├── models.py                ← 기사 데이터의 공통 양식 정의
│   ├── collector.py             ← 4개국 수집기를 하나로 묶는 통합 호출
│   ├── preprocess.py            ← 수집된 기사 정제
│   └── sources/                 ← 나라별 수집기 (각자 담당)
│       ├── japan.py             ← 야후재팬 크롤링 (서미영)
│       ├── arab.py              ← GNews API (서미영)
│       ├── korea.py             ← 네이버 뉴스 API (한정희)
│       └── usa.py               ← NYT API (한정희)
│
├── clustering/                  ← "비슷한 기사를 어떻게 묶는가"
│   ├── embedder.py              ← 기사 텍스트 → 숫자 벡터 변환
│   ├── cluster_builder.py       ← BERTopic 1차 클러스터링
│   └── hierarchy_builder.py     ← BERTopic 2차 클러스터링 (MVP 이후)
│
├── jobs/                        ← "언제, 어떤 순서로 실행하는가"
│   ├── collect_articles.py      ← 수집 job (단독 실행 가능)
│   ├── build_issue_clusters.py  ← 클러스터링 job (단독 실행 가능)
│   └── scheduler.py             ← 1시간 자동 반복 (MVP 이후 활성화)
│
└── core/
    └── config.py                ← 환경변수(API 키 등) 로드
```

---

## collection/ — 기사 수집 영역

### `collection/models.py` — 공통 데이터 양식

**한 줄 설명**: 모든 수집기가 반드시 이 형태로 데이터를 반환해야 한다는 약속.

서미영과 한정희가 각자 수집기를 만들 때 날짜 키를 `published_at`으로 쓸지
`publishedAt`으로 쓸지 의견이 다를 수 있다.
이 파일이 "반드시 `published_at`이어야 한다"는 계약서 역할을 해서
합칠 때 터지는 에러를 미리 방지한다.

**포함 클래스:**

```
Article          ← 기사 1건의 양식
  title          기사 제목
  content        기사 본문
  url            기사 주소 (중복 제거 기준)
  category       카테고리 (없으면 "general")
  published_at   기사 발행시각
  collected_at   우리가 수집한 시각
  source_name    언론사 이름
  country        나라 이름 한국어 ("일본", "아랍", "한국", "미국")
  country_code   ISO 3166-1 국가코드 ("jp", "sa", "kr", "us")
  lang           ISO 639-1 언어코드 ("ja", "ar", "ko", "en")
  content_len    본문 글자 수 (자동 계산)
  clean_text     제목+본문 합친 텍스트 (클러스터링 입력용, 전처리 후 채워짐)

ClusterResult    ← 클러스터링 결과 1개의 양식
  topic_id       BERTopic이 부여한 클러스터 번호
  rank           핫이슈 순위 (1 = 가장 핫함)
  article_count  이 클러스터에 속한 기사 수
  keywords       BERTopic이 뽑은 대표 키워드 나열
  issue_name     Gemini가 만든 자연스러운 이름 (MVP에서는 비어있음)
  article_indices Article 리스트에서 이 클러스터에 속한 기사의 위치(인덱스)
```

---

### `collection/sources/japan.py` — 야후재팬 수집기

**담당**: 서미영

**한 줄 설명**: 야후재팬 8개 카테고리에서 기사 URL/제목/언론사를 수집하고,
각 기사 페이지에 접속해서 본문을 가져온다.

**왜 Playwright를 쓰나**

야후재팬 카테고리 페이지는 JavaScript로 기사 목록을 동적으로 로딩한다.
일반 `requests.get()`으로 가져오면 JavaScript가 실행되지 않아서 빈 HTML이 온다.
Playwright는 실제 Chrome 브라우저를 띄워서 JavaScript까지 실행한 결과를 준다.
단, 기사 본문 페이지는 서버에서 완성된 HTML을 주기 때문에 `requests`로 가져온다.

```
카테고리 페이지  →  Playwright (JS 동적 렌더링 필요)
기사 본문 페이지  →  requests (정적 HTML, 속도 빠름)
```

**주요 함수:**

```
_fetch_urls(page, url, category)
  카테고리 페이지 최대 3페이지 순회
  기사 URL + 제목 + 언론사 + 날짜 추출
  야후재팬에는 카드 타입이 2가지라 둘 다 파싱

_get_article(url)
  기사 URL로 직접 접속 → 본문 텍스트 추출
  발행시각도 함께 추출 (time 태그 → meta 태그 → 정규식 순서로 시도)

_parse_date(date_str, fallback)
  "4/28(火) 17:23" 같은 일본식 날짜 문자열을 datetime 객체로 변환

fetch_japan_articles()
  위 함수들을 조합해서 Article 리스트로 반환
  기사 1건당 0.3초 대기 (IP 차단 방지)
```

---

### `collection/sources/arab.py` — GNews API 수집기

**담당**: 서미영

**한 줄 설명**: GNews API에 아랍어 뉴스를 요청해서 Article 리스트로 반환한다.

**왜 크롤링 대신 API를 쓰나**

아랍권 1위 뉴스 사이트 알자지라(aljazeera.net)는 robots.txt에서 크롤링을 금지하고,
기술적으로도 봇을 완전히 차단한다.
GNews는 80,000개 언론사 기사를 수집해서 API로 합법적으로 제공하는 서비스다.

**주의사항**: 무료 플랜은 하루 100건 한도. 테스트를 여러 번 돌리면 소진된다.

**`country_code = "sa"` 이유**

`"ar"`은 아랍어를 뜻하는 **언어코드**(ISO 639-1)이지 국가코드가 아니다.
국가코드(ISO 3166-1)로는 사우디아라비아를 뜻하는 `"sa"`를 써야 한다.
3D 지구본에서 어느 나라 위에 버블을 올릴지 결정할 때 국가코드를 쓰기 때문에 중요하다.

---

### `collection/collector.py` — 수집 오케스트레이터

**한 줄 설명**: japan, arab, korea, usa 4개 수집기를 차례로 호출해서 결과를 하나로 합친다.

**왜 순차 실행(await)인가**

Playwright로 Chrome 브라우저를 동시에 여러 개 띄우면 메모리가 폭증한다.
`asyncio.gather()`로 동시 실행하는 대신 하나씩 순서대로 실행한다.

**각 수집기가 실패해도 나머지는 계속 실행**

`_safe()` 래퍼 함수로 감싸서, 야후재팬 크롤링이 실패해도 GNews 수집은 계속 된다.

---

### `collection/preprocess.py` — 기사 정제

**한 줄 설명**: 수집된 기사에서 쓸 수 없는 것을 버리고, 클러스터링에 쓸 텍스트를 만든다.

**하는 일 3가지:**

```
1. URL 기준 중복 제거
   같은 기사가 여러 카테고리에 올라오는 경우 제거
   URL은 기사마다 고유하므로 같은 URL = 같은 기사

2. 본문 100자 이하 기사 제거
   동영상 기사, 광고성 기사, 사진 기사는 본문이 거의 없음
   내용 없는 기사를 클러스터링에 넣으면 엉뚱한 군집에 들어감

3. clean_text 생성
   제목 + 본문을 하나의 문자열로 합침
   이것이 BERTopic에 들어가는 최종 텍스트
   예: "트럼프 관세 협상 미국 정부는 오늘 한국산 자동차에..."
```

```
group_by_country()
  country_code 기준으로 나라별로 분리
  클러스터링을 나라별로 따로 돌리기 때문에 필요
```

---

## clustering/ — 클러스터링 영역

### `clustering/embedder.py` — 텍스트 → 숫자 벡터 변환

**한 줄 설명**: 기사 텍스트를 컴퓨터가 "비슷하다/다르다"를 계산할 수 있는 숫자로 바꾼다.

**비유**

컴퓨터는 "트럼프 관세"와 "미국 관세 협상"이 비슷한 내용인지 텍스트만 보고 판단 못 한다.
기사를 384개 숫자로 이루어진 좌표(벡터)로 바꾸면,
두 기사의 좌표 거리가 가까울수록 비슷한 내용이다.

```
"트럼프 관세"     → [0.23, 0.87, 0.12, ... (384개 숫자)]
"미국 관세 협상"  → [0.25, 0.85, 0.14, ... (384개 숫자)] ← 거리 가까움 = 비슷한 기사
"일본 지진"       → [0.91, 0.23, 0.67, ... (384개 숫자)] ← 거리 멀음 = 다른 기사
```

**모델: `paraphrase-multilingual-MiniLM-L12-v2`**

- 50개 이상 언어를 하나의 벡터 공간에 매핑
- 한국어 "트럼프 관세"와 일본어 "トランプ関税"가 비슷한 벡터값을 가짐
- 다국어 서비스에 필수

**모델은 한 번만 로드**

약 400MB 모델 파일을 매번 불러오면 낭비다.
프로그램 시작 시 한 번만 로드하고 계속 재사용한다(Singleton 패턴).

---

### `clustering/cluster_builder.py` — 1차 클러스터링

**한 줄 설명**: 비슷한 기사끼리 자동으로 묶어서 "이슈"를 만들고, 기사가 많은 이슈 Top 10을 뽑는다.

**왜 기사 수 = 핫이슈인가**

"트럼프 관세" 이슈에 50개 기사가 나왔다는 건 50개 언론사가 이 이슈를 다루고 있다는 뜻.
8개 기사밖에 없는 다른 이슈보다 훨씬 더 핫하다.
군집 크기(기사 수)로 핫이슈 순위를 매기는 것이 이 서비스의 핵심 아이디어다.

**왜 나라별로 따로 클러스터링하나**

일본어 기사와 한국어 기사를 섞어서 클러스터링하면 벡터 분포가 달라서
"일본어+한국어 혼합 이슈"가 나온다. 나라별 이슈 구분이 안 된다.
BERTopic 공식 문서도 다국어 데이터는 언어별로 분리하라고 권고한다.

**사용 알고리즘:**

```
UMAP      384차원 벡터 → 5차원으로 압축
          고차원 데이터를 직접 클러스터링하면 비효율적이라 먼저 압축
          
HDBSCAN   압축된 벡터에서 군집을 찾음
          K-Means와 달리 군집 수를 미리 정할 필요 없음
          이슈가 몇 개 나올지 알 수 없으므로 자동 결정이 적합

BERTopic  UMAP + HDBSCAN을 감싸는 래퍼
          각 군집의 대표 키워드도 함께 뽑아줌
```

---

### `clustering/hierarchy_builder.py` — 2차 클러스터링

**한 줄 설명**: 1차 이슈 안을 다시 세분화해서 서비스의 "버블 줌인" 기능에 쓸 세부 키워드를 만든다.

**MVP에서는 빈 dict 반환** — 1차 클러스터링 결과 확인 후 구현 예정.

**구현 후 동작 예시:**
```
1차 "트럼프 관세" 이슈 (50건)
    ↓ 50건만 다시 BERTopic
세부 클러스터 A: "반도체 관세" (20건)
세부 클러스터 B: "자동차 관세" (15건)
세부 클러스터 C: "한미 협상"   (12건)
```

---

## jobs/ — 실행 영역

### `jobs/collect_articles.py` — 수집 job

**한 줄 설명**: 수집 → 전처리 → 나라별 분리를 순서대로 실행하고 결과를 반환한다.

**단독 실행 가능:**
```bash
python -m app.jobs.collect_articles
```

실행하면 수집 건수와 샘플 기사를 콘솔에 출력해서 수집이 정상인지 확인할 수 있다.

**cluster job에 데이터를 넘기는 역할만 한다**

이 파일 안에 클러스터링 코드가 없다.
수집 결과를 반환(`return by_country`)하고, 사용은 cluster job이 한다.
분리된 이유: 수집만 따로 재실행하거나, 클러스터링만 파라미터 바꿔서 재실행하기 위해.

---

### `jobs/build_issue_clusters.py` — 클러스터링 job

**한 줄 설명**: 수집 결과를 받아서 클러스터링하고 콘솔에 Top 10 이슈를 출력한다.

**단독 실행 가능:**
```bash
python -m app.jobs.build_issue_clusters
```

실행하면 내부에서 collect job을 먼저 실행하고, 이어서 클러스터링까지 한 번에 돌린다.

**collect를 내부에서 호출하지 않는 이유**

스케줄러가 collect job과 cluster job을 모두 등록할 때,
cluster job이 내부에서 또 collect를 호출하면 수집이 두 번 실행된다.
GNews API는 하루 100건 한도이므로 두 번 호출하면 200건을 쓰게 된다.
cluster job은 데이터를 **인자로 받는** 구조여서 이 문제를 피한다.

```python
# 나쁜 구조 (cluster job 내부에서 collect 호출)
async def run():
    articles = await collect()   # 수집 발생
    cluster(articles)

# 좋은 구조 (인자로 받음)
async def run(articles_by_country):  # 이미 수집된 데이터를 받음
    cluster(articles_by_country)
```

---

### `jobs/scheduler.py` — 자동 스케줄러 (MVP 이후)

**한 줄 설명**: 수집 + 클러스터링 파이프라인을 1시간마다 자동으로 반복한다.

**MVP에서는 비활성화** — `main.py`에서 주석 처리된 상태.
1차 클러스터링 결과가 정상 확인된 후 `main.py`의 `start_scheduler()` 주석을 해제한다.

**왜 APScheduler인가**

Celery는 더 강력하지만 별도 Redis/RabbitMQ 서버가 필요하고 설정이 복잡하다.
APScheduler는 FastAPI 프로세스 안에서 돌아서 별도 서버가 필요 없다.
1시간 간격의 단순 배치 작업에는 APScheduler로 충분하다.

---

## core/config.py — 환경변수 로드

**한 줄 설명**: `.env` 파일에 저장된 API 키와 설정값을 코드에서 쓸 수 있게 불러온다.

**왜 코드에 키를 직접 쓰면 안 되나**

```python
# 절대 하면 안 됨
GNEWS_API_KEY = "abc123xyz..."
```

이렇게 쓰면 GitLab에 push하는 순간 키가 공개된다.
환경변수로 관리하면 키는 `.env` 파일에만 있고, `.gitignore`로 push를 막는다.

**뉴스 파이프라인을 위해 추가된 키:**
```
naver_client_id      → korea.py에서 사용
naver_client_secret  → korea.py에서 사용
nyt_api_key          → usa.py에서 사용
gnews_api_key        → arab.py에서 사용
```

---

## 파일 간 호출 흐름

```
build_issue_clusters.py (__main__)
  └── collect_articles.run()
        └── collector.collect_articles()
              ├── japan.fetch_japan_articles()   → [Article, ...]
              └── arab.fetch_arab_articles()     → [Article, ...]
        └── preprocess.preprocess_articles()    → [Article, ...] (정제됨)
        └── preprocess.group_by_country()       → {"jp": [...], "sa": [...]}
  └── build_issue_clusters.run(articles_by_country)
        └── cluster_builder.build_issue_clusters()
              └── embedder.embed_documents()    → ndarray (벡터)
              └── BERTopic.fit_transform()      → [ClusterResult, ...]
        └── hierarchy_builder.build_cluster_hierarchy()  → {} (MVP)
        └── 콘솔 출력
```
