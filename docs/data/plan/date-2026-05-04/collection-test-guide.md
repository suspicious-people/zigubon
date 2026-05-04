# 수집기 테스트 & 출력 확인 가이드

작성일: 2026-05-04  
대상: `apps/ai-service/tests/collection/`

---

## 1. 파일 구조

```
apps/ai-service/
├── pytest.ini                   ← pytest 설정 (PYTHONPATH 자동 지정)
├── requirements-dev.txt         ← pytest 설치용
└── tests/
    └── collection/
        ├── check_japan.py       ← 일본: 실제 크롤링, 결과 출력
        ├── check_arab.py        ← 아랍: 실제 API 호출, 결과 출력
        ├── check_korea.py       ← 한국: 실제 크롤링, 결과 출력
        ├── check_usa.py         ← 미국: 실제 API 호출, 결과 출력
        ├── test_models.py       ← Article 모델 공통 자동 검증
        ├── test_japan.py        ← 일본 파싱 함수 자동 검증
        ├── test_arab.py         ← 아랍 컬럼 자동 검증
        ├── test_korea.py        ← 한국 파싱 로직 자동 검증
        └── test_usa.py          ← 미국 컬럼 자동 검증
```

---

## 2. check_*.py vs test_*.py — 뭐가 다른가?

### check_*.py — "실제 데이터를 가져와서 컬럼이 잘 나오나 눈으로 확인"

**실제 크롤링 / API 호출**을 해서 기사 2~3건을 가져온 뒤 전체 컬럼을 터미널에 출력한다.  
`published_at`, `content_len`, `source_name`, 본문 전체 등이 의도한 대로 나오는지 **사람이 직접 눈으로 판단**한다.

**이럴 때 쓴다:**
- 수집기 코드를 고쳤는데 실제로 잘 되는지 눈으로 확인하고 싶을 때
- 새 나라/카테고리 추가 후 어떤 데이터가 들어오는지 처음 확인할 때

**실행하면 이렇게 나온다:**
```
🇯🇵 일본 수집기 실제 크롤링 샘플 (국내 카테고리 2건)

[1] 국내 | 岩手県山林火災　大槌町が鎮圧宣言
─────────────────────────────────────────────────────────────
  url          : https://news.yahoo.co.jp/articles/abc123
  source_name  : 共同通信
  published_at : 2026-05-03 08:10:00+00:00 ✅
  collected_at : 2026-05-03 10:00:00+00:00
  country_code : jp  /  lang: ja
  content_len  : 1290 ✅

  [본문 전체]
  岩手県山林火災。大槌町が鎮圧宣言を行った。消防によると午前8時...（이하 전체 텍스트）
```

⚠️ 표시가 붙으면 문제 있는 것:
- `published_at == collected_at ⚠️` → 날짜 파싱 실패, 수집 시각이 그대로 들어간 것
- `content_len 0 ⚠️` → 본문이 비어있는 것
- `source_name (없음) ⚠️` → 언론사명 추출 실패

---

### test_*.py — "코드를 고쳤을 때 예전 버그가 다시 생기지 않았는지 자동 확인"

실제 크롤링 없이 샘플 입력을 파싱 함수에 넣고 기대한 결과가 나오는지 **자동으로** 검증한다.  
출력은 `PASSED` / `FAILED` 뿐이고 데이터 값은 안 보인다.

**이럴 때 쓴다:**
- 수집기 코드 수정 후 커밋하기 전에, 이전에 고쳤던 버그들이 재발하지 않았는지 0.5초 만에 한 번에 체크할 때

**예시:** `japan.py`의 `_get_published_at()`을 누군가 수정했을 때,  
`datetime="datetime"` 리터럴 버그 픽스가 실수로 되돌아갔다면 → `test_japan.py`가 즉시 `FAILED`로 잡아줌  
(크롤링 20분 기다릴 필요 없음)

**실행하면 이렇게 나온다:**
```
tests/collection/test_japan.py::TestParseDate::test_iso_format PASSED
tests/collection/test_japan.py::TestGetPublishedAt::test_time_datetime_literal_ignored PASSED
...
50 passed in 0.42s
```

**한 줄 요약:**
- `check_*.py` → 실제 데이터를 **눈으로 확인** (사람이 판단, 크롤링/API 필요)
- `test_*.py` → 파싱 로직을 **자동 검증** (컴퓨터가 판단, 크롤링 불필요)

---

## 3. 실행 방법

> Git Bash에서 `python` 명령은 Windows Store alias라 안 된다.  
> alias를 등록하거나 VS Code에서 ▶ 버튼을 쓰면 된다.

```bash
# alias 등록 (한 번만 설정)
echo "alias python='/c/Users/SSAFY/miniforge3/python.exe'" >> ~/.bashrc
source ~/.bashrc
```

### check_*.py 실행 (실제 데이터 출력 확인)

**VS Code에서:** 파일 열고 우측 상단 ▶ 버튼 클릭  
**터미널에서:**

```bash
cd apps/ai-service

python tests/collection/check_japan.py   # 일본 국내 2건 (2~3분 소요)
python tests/collection/check_arab.py    # 아랍 general 3건 (수초)
python tests/collection/check_korea.py   # 한국 정치 2건 (2~3분 소요)
python tests/collection/check_usa.py     # 미국 Politics 3건 (수초)
```

> 일본/한국은 Playwright 실제 브라우저 크롤링이라 2~3분 걸린다.  
> 아랍/미국은 API 호출이라 수초 내 완료된다.

### test_*.py 실행 (자동 회귀 감지)

```bash
cd apps/ai-service

# 전체 한 번에 (0.5초)
python -m pytest tests/collection/ -v

# 나라별로
python -m pytest tests/collection/test_japan.py -v
python -m pytest tests/collection/test_arab.py -v
python -m pytest tests/collection/test_korea.py -v
python -m pytest tests/collection/test_usa.py -v
```

---

## 4. test_*.py 가 정확히 뭘 체크하나

### test_models.py — Article 모델 공통

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_content_len_auto_computed` | `content_len`을 직접 안 넣어도 `len(content)`로 자동 계산되는지 |
| `test_content_len_not_overwritten_when_provided` | `content_len`을 직접 넣으면 덮어쓰지 않는지 |
| `test_clean_text_default_empty` | `clean_text`는 기본값이 `""`인지 (전처리 전에는 비어있어야 함) |
| `test_country_code_stored` | `jp`, `sa`, `kr`, `us` 4개 국가코드가 그대로 저장되는지 |
| `test_lang_stored` | `ja`, `ar`, `ko`, `en` 4개 언어코드가 그대로 저장되는지 |
| `test_published_at_is_datetime` | `published_at`이 문자열이 아닌 `datetime` 타입이고 타임존 정보가 있는지 |

---

### test_japan.py — 일본 파싱 함수

**TestParseDate — 날짜 문자열 변환 함수 (`_parse_date`)**

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_iso_format` | `"2026-05-03T08:10:00+00:00"` 같은 ISO 형식이 정확한 datetime으로 변환되는지 |
| `test_yahoo_card_format` | 야후 카드의 `"5/3(日) 8:10"` 형식이 파싱되는지 |
| `test_literal_datetime_string_returns_fallback` | `"datetime"` 리터럴(Yahoo Japan 버그)이 날짜가 아닌 fallback을 반환하는지 |
| `test_empty_string_returns_fallback` | 빈 문자열이면 fallback을 반환하는지 |
| `test_garbage_string_returns_fallback` | 파싱 불가 문자열이면 fallback을 반환하는지 |

> **배경:** Yahoo Japan `<time datetime="datetime">` — `datetime` 속성에 ISO 날짜 대신 리터럴 문자열 `"datetime"`이 들어옴.  
> `"datetime"`은 truthy라서 조건문을 통과해 `_parse_date("datetime", fallback)`이 호출됐고,  
> 파싱 실패 시 fallback을 반환하지 않아 `published_at = collected_at` 버그 발생.  
> 이 테스트가 없으면 코드 수정 시 같은 버그가 재발해도 20분 크롤링 전까진 모름.

**TestGetPublishedAt — HTML에서 날짜 추출 함수 (`_get_published_at`)**

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_meta_published_time` | `<meta property="article:published_time">` 태그에서 날짜를 추출하는지 |
| `test_time_datetime_valid_iso` | `datetime` 속성이 유효한 ISO 날짜이면 그 값을 쓰는지 |
| `test_time_datetime_literal_ignored` | `datetime="datetime"` 리터럴이면 속성 대신 태그 텍스트에서 날짜를 파싱하는지 |
| `test_no_date_returns_empty` | 날짜 정보가 아예 없으면 `""` 반환하는지 |

**TestCleanContent — 본문 노이즈 제거 함수 (`_clean_content`)**

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_removes_pagination` | `前へ 次へ 1/3ページ` 같은 페이지 이동 텍스트가 제거되는지 |
| `test_removes_related_articles_section` | `【関連記事】` 이후 내용이 잘리는지 |
| `test_removes_video_section` | `【動画】` 이후 내용이 잘리는지 |
| `test_empty_input` | 빈 문자열 입력 시 오류 없이 `""` 반환하는지 |
| `test_normal_text_unchanged` | 정상 본문은 그대로 보존되는지 |

**TestJapanArticle — 일본 Article 생성**

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_required_columns` | title, content, url, source_name, category 가 비어있지 않은지 |
| `test_content_len_computed` | 일본어 content에서 content_len이 올바르게 계산되는지 |
| `test_published_at_not_equal_collected_at` | published_at과 collected_at이 다른 값일 때 구분되는지 |

---

### test_arab.py — 아랍 GNews 응답 → Article

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_country_code_is_sa` | country_code가 `"sa"` (사우디아라비아 ISO)인지 (`"ar"`은 언어코드라 틀림) |
| `test_lang_is_ar` | lang이 `"ar"`인지 |
| `test_source_name_extracted` | `item["source"]["name"]`에서 언론사명이 제대로 추출되는지 |
| `test_content_len_computed` | 아랍어 content 길이가 올바르게 계산되는지 |
| `test_published_at_parsed_as_datetime` | `"2026-05-03T10:00:00Z"` 문자열이 datetime 타입으로 변환되는지 |
| `test_required_columns_non_empty` | title, content, url, source_name이 비어있지 않은지 |
| `test_category_stored` | general, nation, business, world 카테고리가 그대로 저장되는지 |
| `test_missing_source_name_defaults_empty` | source 딕셔너리가 비어있으면 source_name이 `""` 인지 (오류 없이 처리) |

---

### test_korea.py — 네이버 HTML 파싱 → Article

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_title_extracted` | `#title_area span` 에서 제목이 올바르게 추출되는지 |
| `test_country_code_is_kr` | country_code가 `"kr"`인지 |
| `test_lang_is_ko` | lang이 `"ko"`인지 |
| `test_content_len_computed` | 한국어 content 길이가 올바르게 계산되는지 |
| `test_byline_removed_from_content` | `class="byline"` (기자명/이메일) 이 content에서 제거됐는지 |
| `test_article_footer_removed_from_content` | `class="article_footer"` (저작권 문구 등) 이 제거됐는지 |
| `test_actual_content_preserved` | 노이즈 제거 후에도 실제 기사 본문은 남아있는지 |
| `test_category_stored` | 정치, 경제, 사회, 생활/문화, IT/과학 5개 카테고리가 저장되는지 |
| `test_missing_title_returns_none` | `#title_area`가 없으면 `None`을 반환하는지 (수집기에서 건너뜀) |
| `test_missing_body_returns_none` | `#newsct_article`이 없으면 `None`을 반환하는지 |

---

### test_usa.py — NYT API 응답 → Article

| 테스트 이름 | 뭘 체크하나 |
|------------|-----------|
| `test_country_code_is_us` | country_code가 `"us"`인지 |
| `test_lang_is_en` | lang이 `"en"`인지 |
| `test_source_name_is_nyt` | source_name이 `"New York Times"`인지 |
| `test_title_extracted` | `d["headline"]["main"]`에서 제목이 추출되는지 |
| `test_content_len_computed` | content_len이 올바르게 계산되는지 |
| `test_abstract_fallback_to_lead_paragraph` | abstract가 비어있으면 lead_paragraph를 content로 쓰는지 |
| `test_pub_date_plus0000_parsed_as_datetime` | NYT 날짜 형식 `"+0000"` 이 datetime으로 파싱되는지 (파싱 실패 시 S6-10 fix 필요) |
| `test_category_stored` | Politics, Business, Technology 등 6개 desk가 저장되는지 |
| `test_required_columns_non_empty` | title, url이 비어있지 않은지 |

---

## 5. 언제 뭘 실행하면 되나

| 상황 | 실행할 것 |
|------|---------|
| 수집기 코드 수정 후 실제 데이터 확인 | `check_japan.py` 등 해당 나라 스크립트 (VS Code ▶) |
| 수집기 코드 수정 후 커밋 전 안전 확인 | `python -m pytest tests/collection/ -v` |
| 새 파싱 버그 발견 시 | `check_*.py` 에 해당 케이스 추가 → 원인 파악 → `test_*.py` 에 테스트 추가 → 수정 |
