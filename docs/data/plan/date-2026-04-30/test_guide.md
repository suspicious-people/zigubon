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
  → 일본 N건, 아랍 N건 수집됐는지 확인
        ↓
[STEP 2] 클러스터링 테스트
  python -m app.jobs.build_issue_clusters
  → 나라별 Top 10 이슈 키워드 콘솔 출력 확인
        ↓
[이후] DB 저장 / 스케줄러 / Gemini 이슈 네이밍 추가
```

모든 명령은 **`apps/ai-service/` 디렉토리**에서 실행한다.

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
| `GNEWS_API_KEY` | [gnews.io](https://gnews.io) → 회원가입 → 무료 API 키 | 서미영 |
| `NAVER_CLIENT_ID` / `NAVER_CLIENT_SECRET` | [developers.naver.com](https://developers.naver.com) → 애플리케이션 등록 → 뉴스 검색 | 한정희 |
| `NYT_API_KEY` | [developer.nytimes.com](https://developer.nytimes.com) → Create App | 한정희 |

GNews 무료 플랜은 **하루 100건** 한도다. 테스트를 여러 번 돌리면 금방 소진되니 주의.

---

### 3. .env 파일 작성

`apps/ai-service/` 안에 `.env` 파일을 새로 만들고 아래 내용을 채운다.

```
GNEWS_API_KEY=여기에_발급받은_키
NAVER_CLIENT_ID=여기에_발급받은_키
NAVER_CLIENT_SECRET=여기에_발급받은_키
NYT_API_KEY=여기에_발급받은_키
```

> **주의**: `.env` 파일은 절대 GitLab에 push하면 안 된다.
> `.gitignore`에 `.env`가 있는지 반드시 확인한다.

---

## STEP 1. 수집 테스트

```bash
python -m app.jobs.collect_articles
```

### 이 명령이 하는 일

```
1. japan.py  → 야후재팬 8개 카테고리 크롤링 (Playwright)
2. arab.py   → GNews API 호출 (httpx)
3. preprocess → URL 중복 제거 + 100자 이하 기사 필터
4. group_by_country → 나라별로 분리
5. 콘솔에 결과 출력
```

### 기대 출력

```
2026-04-30 09:00:00 [INFO] [job:collect] 시작
2026-04-30 09:00:00 [INFO] [collect] 일본 230건
2026-04-30 09:00:05 [INFO] [collect] 아랍 100건
2026-04-30 09:00:05 [INFO] [preprocess] 330 → 중복제거 310 → 단문제거 280
2026-04-30 09:00:05 [INFO] [job:collect] jp: 200건
2026-04-30 09:00:05 [INFO] [job:collect] sa: 80건

==================================================
수집 결과
==================================================

[jp] 200건
  샘플 제목: トランプ大統領、関税引き上げ方針を発表
  본문 길이: 1245자
  언론사:   朝日新聞

[sa] 80건
  샘플 제목: ...
  본문 길이: 1996자
  언론사:   Al Arabiya
```

### 확인 포인트

| 확인 항목 | 정상 범위 | 문제 시 |
|-----------|----------|---------|
| 일본 수집 건수 | 150건 이상 | 야후재팬 HTML 구조가 바뀌었을 가능성 → japan.py CSS 셀렉터 점검 |
| 아랍 수집 건수 | 70~100건 | API 키 오류 또는 하루 한도 소진 |
| 일본 평균 본문 | 500자 이상 | `_get_article()` 크롤링 실패 → User-Agent 점검 |
| 아랍 평균 본문 | 1000자 이상 | GNews API 응답 이상 |

### 자주 발생하는 오류

**`playwright._impl._errors.TimeoutError`**
→ 야후재팬 페이지 로딩 시간 초과. 네트워크 상태 확인 후 재실행.

**`httpx.HTTPStatusError: 401`**
→ GNews API 키 오류. `.env` 파일의 `GNEWS_API_KEY` 값 확인.

**`httpx.HTTPStatusError: 429`**
→ GNews 하루 100건 한도 초과. 내일 다시 시도.

---

## STEP 2. 클러스터링 테스트

수집이 정상 확인된 후에 실행한다.

```bash
python -m app.jobs.build_issue_clusters
```

### 이 명령이 하는 일

```
1. collect_articles.run() → 수집 + 전처리 (STEP 1과 동일)
2. embed_documents()      → 기사 텍스트 → 384차원 벡터 변환
3. build_issue_clusters() → 나라별 BERTopic 클러스터링
4. 콘솔에 Top 10 이슈 출력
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
| GNews API | 5초 이내 |
| 임베딩 (CPU 기준) | 2~5분 |
| BERTopic 클러스터링 | 1~3분 |
| **전체** | **약 10~20분** |

### 확인 포인트

| 확인 항목 | 정상 범위 | 문제 시 |
|-----------|----------|---------|
| 일본 이슈 개수 | 5~10개 | 3개 미만이면 min_cluster_size 낮추기 |
| 이슈 키워드 | 같은 주제 단어들 | 무작위 단어 나열이면 기사 수 부족 |
| 아랍 이슈 개수 | 2~5개 (100건이라 적음) | 정상, 무료 플랜 한계 |

### 자주 발생하는 오류

**`ValueError: not enough data to cluster`**
→ 기사 수가 너무 적음. 수집 단계부터 다시 확인.

**`RuntimeError: This event loop is already running`**
→ FastAPI 서버가 실행 중인 상태에서 `asyncio.run()` 호출. 서버 끄고 단독 실행.

---

## STEP 3. 한국 + 미국 추가 (한정희님 작업 후)

한정희님이 `sources/korea.py`와 `sources/usa.py`를 완성하면,
`collection/collector.py` 파일 안의 주석 3줄을 해제한다.

```python
# collector.py — 이 부분 주석 해제
from app.collection.sources.korea import fetch_korea_articles
from app.collection.sources.usa import fetch_usa_articles
korea = await _safe(fetch_korea_articles(), "한국")
usa   = await _safe(fetch_usa_articles(),   "미국")

all_articles = japan + arab + korea + usa  # + korea + usa 추가
```

이후 STEP 1 → STEP 2 동일하게 재실행.

---

## STEP 4. 이후 단계 (1차 확인 후)

클러스터링 결과가 정상으로 확인되면 순서대로 추가한다.

```
1. Gemini 이슈 네이밍
   ClusterResult.issue_name 필드에 자연스러운 한국어 이름 생성
   예: "トランプ 関税 協議 貿易 米国" → "트럼프 관세 협상"

2. DB 저장
   클러스터링 결과를 PostgreSQL에 저장
   테이블: articles / issue_clusters / article_cluster_map

3. 스케줄러 활성화
   main.py의 start_scheduler() 주석 해제
   → 1시간마다 수집 + 클러스터링 자동 실행
```
