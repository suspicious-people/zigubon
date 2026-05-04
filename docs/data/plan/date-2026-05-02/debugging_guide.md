# 일본 크롤러 디버깅 가이드

작성일: 2026-05-02
대상 파일: `apps/ai-service/app/collection/sources/japan.py`

---

## 뭐가 문제였나?

야후재팬 뉴스를 수집하면 기사가 415건이나 잡히는데,
**모든 기사의 본문이 0자**였다.

```
[본문 길이]
  본문 없음: 415건   ← 이게 문제
```

제목, 언론사, 날짜는 다 나오는데 **내용(본문)만 없었다.**

---

## 왜 본문이 0자일까? — 먼저 원인 추측하기

코드를 고치기 전에, 왜 그런지 이유를 먼저 추측해야 한다.
추측할 수 있는 이유가 여러 개 있었다:

| 추측 | 설명 |
|------|------|
| A. 셀렉터가 틀림 | 본문을 찾는 CSS 셀렉터가 야후재팬 HTML 구조와 안 맞음 |
| B. 봇 차단 | 야후재팬이 자동화 프로그램임을 감지해서 다른 페이지를 보여줌 |
| C. JS 미실행 | 본문이 자바스크립트로 렌더링되는데 코드가 JS를 실행 못 함 |
| D. 정규식 문제 | 본문 정제 함수(`_clean_content`)가 내용을 전부 지워버림 |

어떤 게 진짜 원인인지 모른 채 코드를 바꾸면 20분짜리 전체 테스트를 매번 돌려야 해서 엄청 비효율적이다. 그래서 **진단용 스크립트**를 따로 만들었다.

---

## 진단 전략 — "작은 실험부터"

> 핵심 원칙: 전체 테스트(20분)를 돌리기 전에, 30초짜리 미니 실험으로 원인을 좁힌다.

### 비유로 설명하면

자동차 시동이 안 걸릴 때, 차 전체를 공장에 맡기기 전에 먼저:
1. 배터리 확인
2. 연료 확인
3. 열쇠 확인

처럼 **작은 것부터 순서대로 확인**하는 것과 같다.

---

## 디버깅 1단계: HTML 구조 파악 (`debug_japan.py` v1)

### 무엇을 확인하려 했나?

야후재팬 기사 페이지의 HTML에 `<article>` 태그가 있는지, 본문을 잡을 수 있는 구조인지 확인.

### 어떤 코드를 만들었나?

`apps/ai-service/debug_japan.py` — 기사 1개만 빠르게 로드해서 HTML 구조를 출력하는 스크립트.

```python
# 카테고리 페이지에서 URL 1개 찾기
await page.goto("https://news.yahoo.co.jp/categories/domestic")
...
url = a["href"]

# 그 URL로 이동해서 HTML 확인
await page.goto(url)
html = await page.content()
soup = BeautifulSoup(html, "html.parser")

print(f"<article> 있음: {bool(soup.select_one('article'))}")
```

### 실행 명령어

```bash
/c/Users/SSAFY/miniforge3/python.exe debug_japan.py
```

> **왜 `python`이 아니라 전체 경로를 씀?**
> miniforge로 설치한 파이썬은 Git Bash에서 `python` 명령어로 바로 못 찾는다.
> 설치된 위치(`/c/Users/SSAFY/miniforge3/`)를 직접 알려줘야 한다.

### 결과

```
<article> 있음: True
div[class*='article'] 있음: True
time[datetime] 있음: True
HTML 길이: 315742 bytes
```

**판단:** HTML에 `<article>` 태그도 있고 본문을 잡을 구조도 있다.
즉 추측 A(셀렉터 틀림), B(봇 차단)는 일단 아닌 것 같다.

---

## 디버깅 2단계: `<article>` 태그 안에 실제 내용이 있나? (v2)

### 무엇을 확인하려 했나?

태그는 있는데 그 안이 비어있을 수도 있다.
(마치 그릇은 있는데 음식이 없는 것처럼)

### 추가한 코드

```python
article_tag = soup2.select_one("article")
if article_tag:
    article_text = article_tag.get_text(separator=" ", strip=True)
    print(f"<article> 안 텍스트: {len(article_text)}자")
    print(article_text[:500])
```

### 결과

```
<article> 태그 텍스트 (1030자)
「殺すつもりはなかった」東京・福生市で...
```

**판단:** `<article>` 안에 1030자의 일본어 기사 내용이 있다!
즉 **HTML에 본문이 존재한다.** 그렇다면 왜 `_get_article()` 함수는 0자를 반환하는 걸까?

---

## 디버깅 3단계: 실제 코드 흐름과 똑같이 시뮬레이션 (v3 - 핵심)

### 왜 시뮬레이션이 필요했나?

지금까지의 테스트는 **새로운 브라우저 탭 1개**로 기사 1개만 확인했다.

하지만 실제 `_get_article()` 함수는:
1. 카테고리 페이지 로딩 탭(`category_page`)이 먼저 여러 페이지를 돌아다님
2. 기사 본문 탭(`article_page`)이 415개의 기사를 연속으로 로드함

→ 이 환경에서도 잘 동작하는지 확인이 필요했다.

### 만든 코드

```python
# 실제 코드와 동일하게 탭 2개 생성
category_page = await browser.new_page()
article_page  = await browser.new_page()

# category_page로 카테고리 로드 먼저
await category_page.goto("https://news.yahoo.co.jp/categories/domestic")

# article_page로 기사 로드 — _get_article()과 완전히 동일
await article_page.goto(url, wait_until="domcontentloaded")
await article_page.wait_for_timeout(1500)
html = await article_page.content()
...

# _clean_content() 정제 함수도 동일하게 적용
cleaned = _clean_content(raw)
print(f"최종 본문: {len(cleaned)}자")
```

그리고 `_clean_content()` 함수 내부에 중간 결과 출력 추가:

```python
def _clean_content(text: str) -> str:
    print(f"  [clean 전]   {len(text)}자")
    text = re.sub(r'^.+?\d+/\d+...')   # 날짜/출처 헤더 제거
    print(f"  [regex1 후]  {len(text)}자")   # 이 숫자가 0이면 정규식이 전부 지운 것
    text = re.sub(r'【関連記事】.*$', ...)   # 관련기사 섹션 제거
    print(f"  [regex2 후]  {len(text)}자")
    ...
```

### 결과

```
[regex1 후]  902자    ← 0이 아니므로 정규식이 정상 동작
[regex2 후]  603자
[최종]       602자    ← 본문 잘 나옴
```

**판단:** 시뮬레이션에서는 602자가 정상 추출됐다!

---

## 디버깅 4단계: 5개 연속 로드 테스트 (v4 - 최종 확인)

### 왜 5개를 연속으로 테스트했나?

혹시 1개는 잘 되는데 여러 개를 연속으로 처리하면 깨지는 건 아닐까?
(브라우저 메모리 누적, 야후재팬 속도 제한 등)

### 코드

```python
for i, url in enumerate(urls[:5], 1):
    await article_page.goto(url, wait_until="domcontentloaded")
    await article_page.wait_for_timeout(1500)
    ...
    print(f"[{i}/5] 본문: {len(cleaned)}자")
```

### 결과

```
[1/5] → 본문: 1585자
[2/5] → 본문: 149자
[3/5] → 본문: 309자
[4/5] → 본문: 413자
[5/5] → 본문: 845자
```

**판단:** 5개 모두 정상! 코드가 맞다는 확인 완료.

---

## 결론 — 진짜 원인은?

이전 테스트(415건 모두 0자)는 **Playwright로 수정하기 전 구버전 코드**로 실행됐던 것이었다.

| 버전 | `_get_article()` 방식 | 결과 |
|------|---------------------|------|
| 구버전 | `requests` 라이브러리 (HTTP 요청만) | 0자 — JS를 실행 못 해서 본문 없음 |
| 신버전 | `Playwright` (실제 브라우저 실행) | 정상 — JS 실행 후 본문 추출 |

야후재팬 기사 본문은 **자바스크립트(JS)** 로 화면에 그려지는 구조다.
`requests`는 JS를 실행하지 못해서 빈 HTML만 받아온다.
`Playwright`는 실제 Chrome 브라우저처럼 JS를 실행해서 완성된 HTML을 받아온다.

---

## 최종 수정 내역

### 1. `japan.py` — `_get_article()` Playwright로 교체

**Before (구버전)**
```python
def _get_article(url: str) -> tuple[str, str]:
    import requests
    resp = requests.get(url, headers=...)
    soup = BeautifulSoup(resp.text, "html.parser")
    ...
```

**After (신버전)**
```python
async def _get_article(page, url: str) -> tuple[str, str]:
    await page.goto(url, wait_until="domcontentloaded")
    await page.wait_for_timeout(1500)   # JS 실행 대기
    soup = BeautifulSoup(await page.content(), "html.parser")
    ...
```

### 2. `japan.py` — `fetch_japan_articles()`에 탭 2개로 분리

```python
async with async_playwright() as p:
    browser = await p.chromium.launch(headless=True)
    category_page = await browser.new_page()   # 카테고리 목록 탭
    article_page  = await browser.new_page()   # 기사 본문 탭 (별도)
```

탭을 2개로 분리한 이유: 하나의 탭이 이 페이지 → 저 페이지 왔다 갔다 하면
앞에서 로드하던 작업이 취소되기 때문에 역할을 나눔.

### 3. `requirements.txt` — `beautifulsoup4` 추가

`bs4` (BeautifulSoup) 라이브러리가 빠져 있었음.
`japan.py`, `korea.py` 모두 이 라이브러리를 사용하므로 추가.

### 4. `japan.py` — 오타 수정 (`01` → `0`)

```python
# Before (SyntaxError)
content_lens = [a.content_len for a in articles if a.content_len > 01]

# After
content_lens = [a.content_len for a in articles if a.content_len > 0]
```

---

## 디버깅 명령어 정리

| 명령어 | 용도 | 소요 시간 |
|--------|------|----------|
| `python debug_japan.py` | HTML 구조 확인, 5개 연속 테스트 | 약 30~60초 |
| `python -m app.collection.sources.japan` | 전체 8개 카테고리 수집 | 약 15~20분 |

> **`-m` 옵션을 쓰는 이유:**
> `python 파일경로.py` 방식으로 실행하면 파이썬이 `app` 패키지를 찾지 못한다.
> `python -m app.collection.sources.japan` 방식은 현재 디렉토리(`apps/ai-service/`)를
> 기준으로 패키지를 찾기 때문에 `from app.collection.models import Article` 같은
> 임포트가 정상 작동한다.

> **`apps/ai-service/` 디렉토리에서 실행해야 하는 이유:**
> 코드 안에 `from app.xxx import yyy` 구문이 있는데,
> 이건 "현재 위치 기준으로 `app` 폴더를 찾아라"는 뜻이다.
> `apps/ai-service/` 안에 `app/` 폴더가 있으므로 여기서 실행해야 한다.

---

## 디버깅 핵심 교훈

1. **전체 테스트(20분)부터 돌리지 말 것** — 30초짜리 미니 테스트로 원인 범위를 좁혀라.
2. **한 번에 하나씩 확인** — HTML 구조 → 태그 내용 → 정제 함수 → 연속 처리 순서로.
3. **중간 값을 출력** — 코드가 어디서 실패하는지 보려면 각 단계 결과를 눈으로 봐야 한다.
4. **원인 없이 코드 수정하지 말 것** — 추측으로 코드를 고치면 고쳐도 왜 됐는지 모른다.

---

# 2라운드 디버깅 — Playwright로 고쳤는데 여전히 0자?

위의 1~4단계 디버깅으로 `_get_article()`이 정상 동작한다고 확인했다.
그런데 전체 실행(`python -m app.collection.sources.japan`) 결과는 **여전히 본문 없음: 415건**이었다.

```
[본문 길이]
  본문 없음: 415건   ← 아직도 이게 문제
```

---

## 2라운드 1단계: `_get_article()` 안에 DBG 출력 추가

### 왜?

`_get_article()` 자체는 정상이라고 확인했는데 결과가 0자면,
두 가지 가능성이 남는다:

- 함수가 아예 호출이 안 되거나
- 함수가 반환한 값이 저장되면서 어딘가서 사라지거나

그래서 함수 **안에** 출력을 넣어서 "실제로 몇 자를 반환하고 있는지" 직접 눈으로 확인했다.

### 추가한 코드

`_get_article()` 함수 안에 전역 카운터와 출력 추가:

```python
_article_call_count = 0  # 진단용 카운터

async def _get_article(page, url: str) -> tuple[str, str]:
    global _article_call_count
    ...
    content = _clean_content(...)
    _article_call_count += 1
    if _article_call_count <= 5:
        print(f"[DBG#{_article_call_count}] content={len(content)}자  url={url[-40:]}", flush=True)
    return content, ...
```

### 결과

```
[DBG#1] article_tag=True  content=349자  url=...
[DBG#2] article_tag=True  content=220자  url=...
[DBG#3] article_tag=True  content=403자  url=...
[DBG#4] article_tag=True  content=503자  url=...
[DBG#5] article_tag=True  content=1293자 url=...
```

**판단:** `_get_article()`은 349자, 220자 등 정상적인 본문을 반환하고 있다!
그런데 최종 결과에는 0자로 저장된다는 뜻이다. 문제는 함수 밖에 있다.

---

## 2라운드 2단계: Article 모델이 content_len을 제대로 계산하나?

### 왜 의심했나?

`_get_article()`이 정상이면 다음에 의심할 곳은 **기사 데이터를 담는 그릇** 인 `Article` 모델이다.

`Article` 모델은 이렇게 생겼다:

```python
class Article(BaseModel):
    content: str
    content_len: int = 0   # 기본값이 0

    @field_validator("content_len", mode="before")
    @classmethod
    def set_content_len(cls, v, info):
        if v == 0 and "content" in info.data:
            return len(info.data["content"])
        return v
```

코드를 읽으면 "content_len이 0이면 content 길이로 계산해준다"처럼 보인다.
그런데 실제로 맞는지 모르니 **테스트 코드로 직접 확인**했다.

### 만든 테스트 (`test_model.py`)

```python
from app.collection.models import Article
from datetime import datetime, timezone

now = datetime.now(timezone.utc)
a = Article(
    title="t",
    content="hello world 123",   # 15자짜리 content
    url="http://x.com",
    ...
)
print("content_len:", a.content_len)   # 15가 나와야 함
print("content:", a.content[:20])
```

### 실행 및 결과

```bash
PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe test_model.py
```

```
content_len: 0      ← 15가 나와야 하는데 0이 나옴!
content: hello world 123
```

**판단:** `content="hello world 123"`(15자)를 넣었는데 `content_len`이 0이다.
`@field_validator`가 전혀 실행되지 않고 있다.

---

## 2라운드 3단계: Pydantic v2의 함정 발견

### 왜 `@field_validator`가 실행 안 될까?

Pydantic(파이썬의 데이터 검증 라이브러리) v2에는 중요한 규칙이 있다:

> **`@field_validator`는 해당 필드가 직접 입력으로 전달될 때만 실행된다.**
> 기본값(`default`)을 사용하는 경우에는 실행되지 않는다.

`Article`을 만들 때 `content_len`을 따로 전달하지 않는다:

```python
Article(
    title=row["title"],
    content=content,
    # content_len 은 여기 없음 → 기본값 0 사용
    ...
)
```

`content_len`은 항상 기본값 `0`으로 처리되니,
validator가 **한 번도 실행되지 않고** 그냥 0으로 유지됐던 것이다.

### 비유로 설명하면

식당에서 주문서를 받을 때만 요리사가 음식을 만든다.
근데 `content_len`은 메뉴에 없으니 주문서에도 없고,
요리사(validator)는 한 번도 불리지 않는다.

---

## 2라운드 수정: `@model_validator(mode="after")` 로 교체

### Before (작동 안 함)

```python
from pydantic import BaseModel, field_validator

@field_validator("content_len", mode="before")
@classmethod
def set_content_len(cls, v, info):
    if v == 0 and "content" in info.data:
        return len(info.data["content"])
    return v
```

`@field_validator` — 특정 필드가 입력으로 올 때만 실행됨.
`content_len`은 입력으로 안 오니까 실행 자체가 안 됨.

### After (수정된 코드)

```python
from pydantic import BaseModel, model_validator

@model_validator(mode="after")
def compute_content_len(self) -> "Article":
    if self.content_len == 0:
        self.content_len = len(self.content)
    return self
```

`@model_validator(mode="after")` — 모든 필드가 다 채워진 **후에** 반드시 실행됨.
`content_len`이 입력으로 안 와도 상관없이, `self.content`를 읽어서 길이를 계산.

### 수정 후 검증

```bash
PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe test_model.py
```

```
content_len: 15     ← 드디어 15가 나옴!
content: hello world 123
```

---

## 최종 전체 실행 결과

```bash
PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe app/collection/sources/japan.py
```

```
일본 수집 결과: 총 408건

[카테고리별 수집 건수]
  국내: 54건  스포츠: 54건  지역: 54건  경제: 53건
  엔터: 53건  과학: 48건  IT: 46건  라이프: 46건

[본문 길이]
  평균: 893자
  최소: 58자
  최대: 4202자
  본문 없음: 0건    ← 드디어 0건!
```

**408건, 본문 없음 0건, 평균 893자 — 완전 해결.**

---

## 실행 명령어 최종 정리

| 명령어 | 용도 | 소요 시간 |
|--------|------|----------|
| `PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe test_model.py` | 모델 단위 테스트 (브라우저 없음) | 1초 |
| `PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe app/collection/sources/japan.py` | 전체 8개 카테고리 수집 | 약 15~20분 |

> **왜 `PYTHONPATH=.`을 붙이나?**
> 코드 안의 `from app.collection.models import Article`은
> "현재 위치에서 `app` 폴더를 찾아라"는 뜻이다.
> `PYTHONPATH=.`을 붙이면 파이썬이 현재 위치(`apps/ai-service/`)를 검색 경로에 추가하므로
> `app` 폴더를 찾을 수 있다.
>
> `python -m app.collection.sources.japan` 방식도 있지만,
> `app/collection/__init__.py`가 `japan.py`를 간접 임포트하기 때문에
> 같은 모듈이 두 번 로드되는 `RuntimeWarning`이 발생한다.
> `PYTHONPATH=.` 방식은 이 문제가 없다.

---

## 전체 디버깅 흐름 한눈에 보기

```
본문 0자 문제 발생
    │
    ├─ 추측 A: 셀렉터 틀림?   → HTML에 <article> 있음 → 아님
    ├─ 추측 B: 봇 차단?       → HTML 315KB 정상 수신  → 아님
    ├─ 추측 C: JS 미실행?     → requests→Playwright 교체 후에도 0자 → 다른 문제
    └─ 추측 D: 정규식 문제?   → _clean_content() 정상 동작 확인   → 아님
         │
         └─ DBG 출력 추가: _get_article()이 실제로 349자, 220자... 반환 중
              │
              └─ test_model.py: Article 모델 자체 테스트
                   content="hello world 123" → content_len: 0  ← 버그 발견!
                   │
                   └─ Pydantic v2 @field_validator는 기본값 필드에 실행 안 됨
                        │
                        └─ @model_validator(mode="after") 로 교체
                             │
                             └─ content_len: 15 → 본문 없음: 0건 → 완료!
```

---

# 3라운드 — 본문 노이즈 제거 & 다중 페이지 수집

2라운드까지는 "본문이 0자" 문제를 고쳤다.
이번엔 **수집된 본문의 품질** 문제를 발견하고 개선했다.

---

## 문제 1: `_clean_content()`가 노이즈를 다 못 지움

### 발견 방법

`quick_check.py`(아래에서 설명)로 실제 content를 눈으로 보다가 발견.

content 안에 아직 이런 쓰레기가 남아있었다:

```
...なお、昨年は長らく... 前へ 1 2 3 4 次へ 1 / 5ページ 記事に関する報告 1 0 0
ありがとうございます。 リアクションは媒体社の支援につながります。
【関連記事】 大地震でまず... 最終更新: 5/3(日) 8:15 プレジデントオンライン
```

| 노이즈 종류 | 예시 |
|------------|------|
| 페이지네이션 | `前へ 1 2 3 4 次へ 1 / 5ページ` |
| 리액션 버튼 | `記事に関する報告 1 0 0 ありがとうございます。リアクションは...` |
| 관련기사 섹션 | `【関連記事】 大地震でまず...` |
| 최종 업데이트 | `最終更新: 5/3(日) 8:15 プレジデントオンライン` |
| 사진 설명 | `- 写真＝iStock.com／SAND555` |

### 수정: `_clean_content()` 정규식 추가

**Before (기존 4개 패턴)**
```python
def _clean_content(text: str) -> str:
    text = re.sub(r'^.+?\d+/\d+\([月火水木金土日]\).+?配信\s*', "", text)
    text = re.sub(r'【関連記事】.*$', "", text, flags=re.DOTALL)
    text = re.sub(r'【動画】.*$', "", text, flags=re.DOTALL)
    text = re.sub(r'（画像[：:].+?）\s*', "", text)
    return text.strip()
```

**After (패턴 추가)**
```python
def _clean_content(text: str) -> str:
    # 제목+날짜+配信 헤더 제거
    text = re.sub(r'^.+?\d+/\d+\([月火水木金土日]\).+?配信\s*', "", text)
    # 사진 설명 제거
    text = re.sub(r'（画像[：:].+?）\s*', "", text)
    text = re.sub(r'[-－]\s*写真＝\S+\s*', "", text)
    text = re.sub(r'[※＊]写真[はをがのに].+?(?=\s)', "", text)
    # 페이지네이션 제거
    text = re.sub(r'前へ[\s\d]+次へ\s*\d+\s*/\s*\d+ページ\s*', "", text)
    # 리액션/보고 버튼 제거
    text = re.sub(r'記事に関する報告[\s\d]+ありがとうございます。\s*リアクションは媒体社の支援につながります。\s*', "", text)
    # 관련기사/동영상 섹션 이후 전부 제거
    text = re.sub(r'【関連記事】.*$', "", text, flags=re.DOTALL)
    text = re.sub(r'【動画】.*$', "", text, flags=re.DOTALL)
    # 최종 업데이트 푸터 제거
    text = re.sub(r'最終更新:.+$', "", text, flags=re.DOTALL)
    return text.strip()
```

---

## 문제 2: 여러 페이지로 나눠진 기사는 첫 페이지만 수집

### 발견 방법

기사 1이 `1 / 5ページ`라고 나오는데 content가 1페이지 분량만 잡혔다.

### 원인

`_get_article()`이 `page.goto(url)` 한 번으로 첫 페이지만 가져오고 끝냈다.

### 수정: `_get_article()`에 페이지네이션 while 루프 추가

```python
async def _get_article(page, url: str) -> tuple[str, str]:
    try:
        await page.goto(url, wait_until="domcontentloaded")
        await page.wait_for_timeout(1500)

        chunks = []
        pub_str = ""

        while True:
            soup = BeautifulSoup(await page.content(), "html.parser")

            if not pub_str:
                pub_str = _get_published_at(soup)

            article_tag = (soup.select_one("article") or ...)
            if article_tag:
                for tag in article_tag.select("script, style, button"):
                    tag.decompose()
                chunk = _clean_content(article_tag.get_text(separator=" ", strip=True))
                if chunk:
                    chunks.append(chunk)

            # "현재 / 전체ページ" 패턴으로 마지막 페이지 판단
            page_match = re.search(r'(\d+)\s*/\s*(\d+)ページ', soup.get_text())
            if not page_match or int(page_match.group(1)) >= int(page_match.group(2)):
                break

            # 次へ 버튼 클릭
            next_btn = page.locator("a:has-text('次へ')").first
            if not await next_btn.count():
                break
            await next_btn.click()
            await page.wait_for_timeout(1500)

        return " ".join(chunks), pub_str
    except Exception as e:
        logger.warning("[japan] 본문 크롤링 실패 %s: %s", url, e)
        return "", ""
```

**핵심 흐름:**
1. 첫 페이지 본문 추출
2. `N / Mページ` 패턴으로 현재/전체 페이지 확인
3. 현재 < 전체면 `次へ` 버튼 클릭 → 다음 페이지 추출
4. 마지막 페이지까지 반복, 전체 내용 합쳐서 반환

---

## 빠른 확인 도구: `quick_check.py` 생성

### 왜 만들었나?

전체 테스트(15~20분)를 돌리지 않고도 **실제 content가 어떻게 생겼는지** 눈으로 보고 싶었다.
1개 카테고리에서 3건만 빠르게 수집해서 모든 컬럼을 출력하는 스크립트.

### 핵심 설계 원칙

`japan.py`의 `_get_article()`, `_parse_date()` 함수를 **그대로 import**해서 사용.
별도로 구현하지 않고 실제 코드와 동일한 로직이 돌아가도록 함.

```python
from app.collection.sources.japan import _get_article, _parse_date

# 카테고리 페이지에서 URL 3개 수집
...

# 실제 _get_article() 사용 — 페이지네이션까지 동일하게 동작
content, pub_str = await _get_article(art_page, row["url"])
```

### 실행 명령어

```bash
PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe quick_check.py
```

### 출력 예시

```
[기사 1]
  title          : お布施12万円のうち7万円が"手数料"で消えた…
  content        : (4200자)
  葬儀や法事に「派遣される僧侶」がいることをご存じだろうか...
  (5페이지 분량 전체)
  url            : https://news.yahoo.co.jp/articles/xxx
  source_name    : プレジデントオンライン
  content_len    : 4200
  ...
```

### 주의: quick_check.py는 진단용 파일

`japan.py`와 달리 `quick_check.py`는 프로덕션 코드가 아님.
빠른 확인용으로만 쓰고, 커밋에는 포함하지 않거나 삭제 권장.
필요할 때 아래 전체 코드를 그대로 복사해서 `apps/ai-service/quick_check.py` 로 만들면 됨.

### `quick_check.py` 전체 코드

**파일 경로:** `apps/ai-service/quick_check.py`
**실행 위치:** `apps/ai-service/` 디렉토리

```python
"""
빠른 데이터 확인용 — 1개 카테고리, 3건만 수집
실행: PYTHONPATH=. /c/Users/SSAFY/miniforge3/python.exe quick_check.py
"""
import asyncio
import re
from datetime import datetime, timezone
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright
from app.collection.models import Article
from app.collection.sources.japan import _get_article, _parse_date
# ↑ japan.py의 실제 함수를 그대로 import — 동일 로직(페이지네이션 포함)이 돌아감


async def main():
    collected_at = datetime.now(timezone.utc)
    articles = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        cat_page = await browser.new_page()   # 카테고리 목록 탭
        art_page = await browser.new_page()   # 기사 본문 탭

        # ── 1. 카테고리 페이지에서 URL + 제목 + 언론사 3건만 수집 ──────────
        await cat_page.goto("https://news.yahoo.co.jp/categories/domestic", wait_until="domcontentloaded")
        await cat_page.wait_for_timeout(2000)
        soup = BeautifulSoup(await cat_page.content(), "html.parser")

        rows = []
        seen = set()
        for a in soup.select('a[href*="news.yahoo.co.jp/articles"]'):
            href = a.get("href", "")
            if not href or href in seen:
                continue
            # 타입 1(일반 카드) / 타입 2(랭킹 카드) 셀렉터 순서대로 시도
            title_el  = a.select_one("div.sc-3ls169-0") or a.select_one("p.sc-1t7ra5j-7")
            source_el = a.select_one("span.sc-fybyzc-5") or a.select_one("span.sc-1t7ra5j-9")
            time_el   = a.select_one("time")
            title   = title_el.get_text(strip=True)  if title_el  else ""
            source  = source_el.get_text(strip=True) if source_el else ""
            pubdate = time_el.get_text(strip=True)   if time_el   else ""
            if title:
                seen.add(href)
                rows.append({"url": href, "title": title, "source_name": source, "published_at": pubdate})
            if len(rows) >= 3:   # 3건에서 멈춤 — 숫자 바꾸면 더 많이 확인 가능
                break

        print(f"URL {len(rows)}개 수집 완료\n")

        # ── 2. 각 기사 본문 수집 ────────────────────────────────────────────
        for row in rows:
            # japan.py의 _get_article() 그대로 사용 — 페이지네이션 자동 처리 포함
            content, pub_str = await _get_article(art_page, row["url"])
            published_at = _parse_date(pub_str or row["published_at"], fallback=collected_at)

            articles.append(Article(
                title=row["title"],
                content=content,
                url=row["url"],
                category="국내",           # 테스트용 고정값 — 다른 카테고리 확인하려면 변경
                published_at=published_at,
                collected_at=collected_at,
                source_name=row["source_name"],
                country="일본",
                country_code="jp",
                lang="ja",
            ))

        await browser.close()

    # ── 3. 모든 컬럼 출력 ───────────────────────────────────────────────────
    for i, a in enumerate(articles, 1):
        print(f"{'='*60}")
        print(f"[기사 {i}]")
        for field, val in a.model_dump().items():
            if field == "content":
                print(f"  {'content':<15}: ({len(val)}자)\n{val}")  # content는 전체 출력
            else:
                print(f"  {field:<15}: {val}")


asyncio.run(main())
```

**카테고리 바꾸고 싶을 때:** `cat_page.goto()`의 URL과 `Article(category=...)` 값을 변경
```python
# 예: 경제 카테고리로 바꾸기
await cat_page.goto("https://news.yahoo.co.jp/categories/business", ...)
articles.append(Article(..., category="경제", ...))
```

---

## 3라운드 이후 최종 상태

| 항목 | 상태 |
|------|------|
| 수집 건수 | 408건 (8개 카테고리) |
| 본문 없음 | 0건 |
| 노이즈 제거 | 헤더/페이지네이션/리액션/관련기사/푸터 모두 제거 |
| 다중 페이지 기사 | 次へ 자동 클릭으로 전체 페이지 수집 |
| 빠른 검증 | `quick_check.py` — 30~60초에 3건 확인 가능 |

---

# 4라운드 — `published_at`이 항상 `collected_at`과 동일

3라운드까지 본문 품질은 해결됐다.
그런데 전체 수집 결과(388건)를 보니 **`published_at`이 모든 기사에서 동일한 값**으로 나왔다.

```
published_at
2026-05-03 16:23:44   ← 수집 시작 시각과 동일 (모든 기사)
2026-05-03 16:23:44
2026-05-03 16:23:44
...
```

수집 시작 시각(`collected_at`)이 UTC 기준 `2026-05-03 16:23:44`였는데, `published_at`이 그것과 완전히 일치 → **fallback 값이 적용되고 있다는 뜻.**

---

## 원인 분석: Yahoo Japan이 `datetime="datetime"` 을 넣는다

`_get_published_at()` 함수의 첫 번째 시도:

```python
t = soup.select_one("time[datetime]")
if t:
    return t.get("datetime", "")  # ← 여기서 "datetime" 문자열이 반환됨
```

야후재팬 기사 페이지 실제 HTML:

```html
<time class="sc-1kng0sa-10 IaIgx" datetime="datetime">
    <span class="sc-1kng0sa-9 ecRfbi">5/1(金)</span>
    <span class="sc-1kng0sa-11 gCHyTX">18:34</span>
</time>
```

`datetime` 속성에 실제 날짜가 아닌 **리터럴 문자열 `"datetime"`** 이 들어있다.
그래서 `t.get("datetime", "")` = `"datetime"` 반환.

이 값이 `_parse_date("datetime", fallback)` 으로 전달되면:
- `datetime.fromisoformat("datetime")` → 파싱 실패
- 날짜 regex → "datetime"에는 숫자가 없으므로 매칭 안 됨
- **→ fallback(collected_at) 반환**

### 추가 함정: `pub_str or row["published_at"]`

`_get_published_at()`이 `"datetime"` 문자열을 반환하면 `pub_str = "datetime"` 이 된다.
`"datetime"`은 빈 문자열이 아니라 truthy이므로 `pub_str or row["published_at"]` 에서
**`row["published_at"]`(카테고리 페이지에서 수집한 실제 날짜 텍스트)로 넘어가지 않고**
`"datetime"` 그대로 `_parse_date()`에 전달됐다.

즉 두 겹의 함정:
1. `datetime` 속성값이 유효하지 않은데 반환해버림
2. 그 값이 truthy라서 카테고리 페이지 날짜를 덮어씌워버림

---

## 진단: `check_date.py` 로 확인

```python
URL = "https://news.yahoo.co.jp/articles/6ae55bb33fe3c46bf3d8d4efa2306cca2f74df45"

t = soup.select_one("time[datetime]")
val = t.get("datetime", "")
print(f"datetime 속성값: {repr(val)}")
```

```
datetime 속성값: 'datetime'    ← 리터럴 문자열임을 확인
```

실제 날짜는 `<time>` 태그 텍스트 안에 있음:

```
time 태그 전체: [
    <time>5/3(日)8:10</time>,               ← 여기에 실제 날짜가 있음
    <time class="...">5/3(日)8:10</time>,
    <time class="..." datetime="datetime">...</time>,
    ...
]
```

---

## 수정: `_get_published_at()` 개선

**Before**

```python
def _get_published_at(soup: BeautifulSoup) -> str:
    try:
        t = soup.select_one("time[datetime]")
        if t:
            return t.get("datetime", "")    # "datetime" 리터럴을 그대로 반환하는 문제
        ...
```

**After**

```python
def _get_published_at(soup: BeautifulSoup) -> str:
    try:
        # datetime 속성이 실제 날짜 문자열인 경우만 사용
        # Yahoo Japan은 datetime="datetime" (리터럴 문자열)을 넣는 경우가 있음
        t = soup.select_one("time[datetime]")
        if t:
            val = t.get("datetime", "")
            if val and val != "datetime":       # 리터럴 "datetime"은 무시
                return val

        m = soup.select_one('meta[property="article:published_time"]')
        if m:
            return m.get("content", "")

        # time 태그 텍스트에서 날짜 패턴 추출 (예: "5/3(日) 8:10")
        for time_tag in soup.select("time"):
            d = re.search(
                r'(\d+)/(\d+)\([月火水木金土日]\)\s*(\d+):(\d+)',
                time_tag.get_text(strip=True),
            )
            if d:
                mo, day, h, mi = d.groups()
                return datetime(
                    datetime.now().year, int(mo), int(day), int(h), int(mi),
                    tzinfo=timezone.utc
                ).isoformat()

        # 페이지 전체 텍스트에서 날짜 패턴 추출
        d = re.search(
            r'(\d+)/(\d+)\([月火水木金土日]\)\s*(\d+):(\d+)',
            soup.get_text()
        )
        if d:
            mo, day, h, mi = d.groups()
            return datetime(
                datetime.now().year, int(mo), int(day), int(h), int(mi),
                tzinfo=timezone.utc
            ).isoformat()
    except Exception:
        pass
    return ""
```

---

## 수정 후 검증

```
datetime 속성값: 'datetime'
time 태그 텍스트에서 추출: 5/3(日)8:10 → 2026-05-03T08:10:00+00:00

최종 published_at: 2026-05-03T08:10:00+00:00    ← 실제 발행 날짜 정상 추출
```

---

## 4라운드 교훈

- **속성값을 믿지 말고 검증하라** — `datetime="datetime"` 같이 의미없는 값을 속성에 넣는 사이트가 있다.
- **truthy 함정** — `""` 과 `"datetime"` 은 둘 다 문자열이지만 하나는 falsy, 하나는 truthy. `or` 연산자로 fallback할 때 예상치 못한 동작이 생길 수 있다.
- **작은 스크립트로 HTML 직접 확인** — `check_date.py` 처럼 문제가 의심되는 태그만 출력하면 30초 안에 원인이 보인다.
