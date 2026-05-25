# 클러스터링 파이프라인 전체 흐름 설명

> 작성일: 2026-05-25  
> 대상 파일: `apps/ai-service/app/clustering/clustering_service.py` 중심

---

## 1. 전체 시스템 구조 한 눈에 보기

```
[기사 수집기 (GNews / RSS)]
        ↓  articles 테이블 저장
[FastAPI AI 서비스]
  └─ run_clustering_pipeline()
        ↓  DB 저장 (issues, issue_articles, pipeline_run_top_issues)
[Spring Boot 백엔드]
  └─ /api/issues → 국가별 TOP 10 조회
        ↓
[Next.js 프론트엔드]
  └─ 사용자에게 HOT 이슈 노출
        ↓
[관리자 페이지]
  └─ 클러스터링 리포트 / HOT SCORE 모니터 HTML 열람
```

지원 국가: `ko` (한국), `ja` (일본), `en` (미국), `ar` (사우디아라비아)

---

## 2. 파이프라인 시작 전: 데이터 수집

파이프라인이 실행되기 전, 별도 수집기가 뉴스 기사를 DB에 쌓는다.

- `articles` 테이블에 원문 제목·본문·URL·카테고리·발행일·언어 코드(`lang`)를 저장
- 임베딩이 아직 없는 기사는 `embedding = NULL`로 저장
- `issue_articles` 테이블에 연결되지 않은 기사가 파이프라인의 처리 대상

---

## 3. 파이프라인 실행 단계별 상세 흐름

### ❶ 파이프라인 시작 준비 (0단계)

```python
run_id = create_pipeline_run(cur)               # pipeline_runs 레코드 생성 (RUNNING 상태)
stale_count = bulk_inactivate_stale_issues(cur, days=7)  # 만료 이슈 INACTIVE 처리
```

**pipeline_run 생성**
- `pipeline_runs` 테이블에 현재 정시각(분·초 = 0) 기준 레코드를 생성
- 같은 시각에 중복 실행되면 `ON CONFLICT DO UPDATE`로 기존 레코드를 덮어씀
- 반환된 `run_id`가 이번 파이프라인의 고유 식별자

**만료 이슈 일괄 INACTIVE 처리**
- 이슈 조회 전에 먼저 실행됨 (중요: 순서)
- `last_detected_at < NOW() - 7일`이고 `status = 'ACTIVE'`(또는 NULL)인 ROOT 이슈를 `INACTIVE`로 전환
- 이 이슈들은 이후 국가별 처리에서 `active_issues` 목록에 포함되지 않음

> **왜 7일 조건이 필요한가?**  
> `bulk_inactivate`는 국가별 처리 루프 *이전*에 실행된다.  
> 오늘 기사가 막 들어올 이슈에 대해 먼저 INACTIVE 처리를 하면 안 되므로,  
> 7일이라는 완충기간을 두어 "오늘 배정될 가능성이 있는 이슈"를 보호한다.

---

### ❷ 새 기사 로드 (1단계)

```python
raw_data = get_new_articles_for_incremental(conn)
# issue_articles에 연결되지 않은 기사만 조회
```

- `issue_articles` 테이블에 없는 기사 = 아직 어떤 이슈에도 배정되지 않은 신규 기사
- 최소 기사 수(`min_article_count = 10`) 미만이면 파이프라인 중단
- 조회된 기사들을 언어(`lang`)로 분류하여 국가별로 묶음

---

### ❸ 임베딩 생성 / 캐시 재사용 (2단계)

각 국가별로:
1. DB에 이미 `embedding`이 저장된 기사 → 캐시 재사용
2. 아직 임베딩이 없는 기사 → Cohere `embed-multilingual-v3.0` 모델로 벡터 생성 (1024차원)
3. 새로 생성된 임베딩은 `articles.embedding` 컬럼에 저장

---

### ❹ 기존 활성 이슈에 기사 배정 (3단계)

```python
active_issues = get_active_root_issues(cur, country_id)
# 조건: ROOT 이슈, 최근 7일, embedding 있음, status = 'ACTIVE'(또는 NULL)
```

- 기존 활성 이슈의 centroid(평균 임베딩)와 새 기사의 임베딩 간 **코사인 유사도** 계산
- 언어별 배정 임계값(threshold):
  | 언어 | 임계값 |
  |------|--------|
  | ko   | 0.80   |
  | ja   | 0.80   |
  | en   | 0.70   |
  | ar   | 0.75   |
  | 기타 | 0.75   |
- 임계값 이상인 기사 → 해당 기존 이슈에 배정 (`assigned_map`)
- 임계값 미만인 기사 → 미배정(`unassigned_indices`) → 5단계에서 신규 이슈 생성

---

### ❺ 기존 이슈 업데이트 (4단계)

배정된 기사가 있는 기존 이슈들에 대해:

**① Bulk Decay (감쇠)**
```sql
UPDATE issues
SET hot_score = 0.37 * COALESCE(hot_score, article_count),
    pipeline_run_id = <run_id>
WHERE representative_country_id = <country_id>
  AND issue_type = 'ROOT'
  AND last_detected_at >= NOW() - INTERVAL '7 days'
  AND (status IS NULL OR status = 'ACTIVE')
```
- 국가 처리 시작 시 **모든 활성 이슈**에 일괄 적용
- 새 기사가 없는 이슈도 포함하여 decay만 적용됨

**② Hot Score EMA 재계산 (기사 배정된 이슈만)**
```
new_hot_score = 0.37 × prev_hot_score + 0.63 × new_article_count
```
- `prev_hot_score`는 bulk decay 이전 값 (메모리에 보관)
- `new_article_count`는 이번 run에서 새로 배정된 기사 수

**③ centroid 갱신**
```
new_centroid = (old_centroid × old_count + sum(new_embs)) / new_count
```
- 이슈의 `embedding`, `article_count`, `last_detected_at`, `pipeline_run_id` 업데이트

**④ RESOLVED 감지**
- 새로 배정된 기사 제목에 종결 키워드 존재 여부 1차 사전 필터:
  | 언어 | 예시 키워드 |
  |------|------------|
  | ko   | 타결, 합의, 해결, 철회, 종료, 종결 |
  | ja   | 合意, 解決, 撤回, 終了 |
  | en   | resolved, settlement, agreement, ceasefire |
  | ar   | اتفاق, حل, انتهى |
- 키워드 감지 시 Gemini에 이슈 제목 + 기사 목록 전달 → 종결 최종 확인
- 확인되면 `status = 'RESOLVED'` 업데이트

**⑤ SUB 이슈 배정**
- ROOT 이슈 안의 SUB 이슈(세부 관점)에도 기사 추가 배정
- SUB 임계값: `0.75`
- 임계값 미달 기사는 ROOT에 직접 배정

---

### ❻ 미배정 기사 → HAC 클러스터링 (5단계)

```python
cluster_output = build_issue_clusters({country_code: unassigned_arts}, {...unassigned_embs})
```

- 기존 이슈에 배정받지 못한 기사들을 대상으로 **Agglomerative Hierarchical Clustering** 수행
- 코사인 거리 행렬 기반, average linkage
- 최소 3건 이상인 클러스터만 이슈로 생성

> 미배정 기사가 10건 미만이면 신규 이슈 생성 단계를 건너뜀 → TOP 10 스냅샷 저장 후 이 국가 처리 종료

---

### ❼ Gemini로 이슈 제목 생성 (6단계)

각 신규 클러스터에 대해:
1. centroid에 가장 가까운 기사 제목 최대 10개 추출
2. Gemini에 국가명 + 제목 목록 전달 → 한국어 이슈 제목 + 검색 키워드 반환
3. 한국어가 아닌 결과가 절반 이상이면 3초 후 재시도 1회

Gemini 응답 실패 시 폴백: `{국가명} {카테고리 이슈}` 형태의 기본 제목

---

### ❽ GNews 기사 보강 (7단계)

- 기사가 25건 미만인 신규 이슈에 한해 GNews API로 관련 기사 추가 검색
- Gemini가 생성한 검색 키워드 사용
- 검색된 기사의 임베딩 ↔ ROOT centroid 코사인 유사도 ≥ 0.75인 것만 DB에 저장

---

### ❾ 신규 이슈 DB 저장 (8단계)

**ROOT 이슈 INSERT**
```sql
INSERT INTO issues (issue_type, title_ko, representative_country_id,
                    pipeline_run_id, hot_score, article_count, embedding,
                    first_detected_at, last_detected_at)
VALUES ('ROOT', <title>, <country_id>, <run_id>,
        <article_count>,   -- 신규 이슈는 hot_score = 기사 수 (초기값)
        <article_count>, <centroid>, NOW(), NOW())
```

> 신규 이슈는 `status` 컬럼이 명시되지 않아도 DB DEFAULT(`'ACTIVE'`)가 적용됨.  
> `create_issue()` 헬퍼를 통한 경로에서는 `'ACTIVE'`를 명시적으로 삽입.

**SUB 이슈 클러스터링 및 INSERT**
- ROOT 내에서 HAC `distance_threshold=0.22`(cosine_sim ≥ 0.78)로 세부 관점 분리
- SUB 이슈도 Gemini로 제목 생성
- 기사는 `issue_articles`에 ROOT + SUB 양쪽에 연결

**TOP 10 스냅샷 저장**
```sql
INSERT INTO pipeline_run_top_issues (pipeline_run_id, issue_id, country_id, rank, hot_score, article_count)
SELECT ... FROM issues
WHERE ... last_detected_at >= NOW() - 7일
      AND (status IS NULL OR status = 'ACTIVE')
ORDER BY hot_score DESC LIMIT 10
```

---

### ❿ Monitor HTML 생성 (모니터링 단계)

국가별 처리가 끝날 때마다 `generate_monitor_html()` 호출:

1. DB에서 직전 run TOP 10 + 이번 run TOP 10 조회
2. 변화 데이터(업데이트된 이슈, 새 이슈, 감쇠만 된 이슈) 종합
3. `reports/{country_name}_monitor.json`에 run 기록 **누적 저장** (최대 30개)
4. `reports/{country_name}_monitor.html` **전체 재생성**
   - 가장 최신 run이 펼쳐진 상태로 렌더링
   - 이전 run들은 접힌 아코디언

---

## 4. 이슈 Lifecycle

```
[신규 기사 클러스터] → 이슈 생성 → ACTIVE
                                        │
                    매 run마다 hot_score 감쇠 + 기사 배정 반복
                                        │
                   ┌────────────────────┴──────────────────────┐
                   ▼                                           ▼
             [7일간 새 기사 없음]                    [종결 키워드 감지]
             bulk_inactivate_stale_issues()          Gemini 확인
                   │                                           │
                INACTIVE                               RESOLVED
         (자연 소멸. 재점화 시 별도                (명시적 종결.
          신규 이슈로 재생성)                        재활성화 없음)
```

### 상태별 의미

| 상태 | 의미 | 조건 |
|------|------|------|
| `ACTIVE` | 이슈 활성 | 이슈 생성 시 설정. 매 run 감쇠+업데이트 |
| `INACTIVE` | 자연 소멸 | `last_detected_at < NOW() - 7일` (새 기사 유입 없음) |
| `RESOLVED` | 명시적 종결 | 종결 키워드 → Gemini 확인 통과 |

### DB 쿼리 호환성

레거시 데이터(기존 `status = NULL` 행)를 위해 모든 활성 이슈 조회는 다음 조건으로 처리:
```sql
AND (status IS NULL OR status = 'ACTIVE')
```

---

## 5. Hot Score 계산 상세

### 공식
```
new_hot_score = 0.37 × prev_hot_score + 0.63 × new_article_count
```

이는 **EMA (지수 이동 평균)** 방식으로, 과거 값을 37% 유지하면서 신규 기사 수를 63% 반영한다.

### 파라미터 의미

| 파라미터 | 값 | 설명 |
|----------|-----|------|
| α (감쇠율) | 0.37 | 이전 hot_score 유지 비율 |
| 1-α | 0.63 | 신규 기사 수 반영 비율 |
| 신규 이슈 초기값 | 기사 수 | `hot_score = article_count` |

### 계산 예시

```
상황 A: 기사가 19건 새로 들어온 이슈 (이전 hot_score = 87.4)
  bulk_decay:  87.4 × 0.37 = 32.3  (이 시점에 DB 저장)
  EMA 재계산:  0.37 × 87.4 + 0.63 × 19 = 32.3 + 12.0 = 44.3  (hot_score 갱신)
  ⇒ 최종 hot_score = 44.3

상황 B: 새 기사 없는 이슈 (이전 hot_score = 74.2)
  bulk_decay:  74.2 × 0.37 = 27.5  (여기서 끝, 재계산 없음)
  ⇒ 최종 hot_score = 27.5
```

### Bulk Decay와 EMA의 관계

`bulk_decay`는 파이프라인 시작 시 **모든 활성 이슈**에 일괄 적용되고,
이후 기사가 배정된 이슈에 한해 EMA 공식으로 재계산한다.

두 식을 전개하면 동일하다:
```
bulk_decay:      new_hs = 0.37 × old_hs
EMA (기사 N건):  new_hs = 0.37 × old_hs + 0.63 × N
```
즉, bulk_decay는 "N=0일 때 EMA"와 같다.

---

## 6. 프론트엔드 노출 흐름

```
Spring Boot
  GET /api/issues/{countryCode}
    → 최신 COMPLETED pipeline_run 조회
    → pipeline_run_top_issues에서 해당 run의 TOP 10 이슈 반환
    → 각 이슈의 title_ko, hot_score, article_count 응답

Next.js (BFF 프록시)
  GET /api/bff/issues/{countryCode}
    → Spring Boot로 프록시

프론트엔드
  → HOT SCORE 순으로 최대 10개 이슈 카드 렌더링
  → 이슈 클릭 시 세부 기사 목록 표시 (최근 7일 ACTIVE 이슈)
```

---

## 7. 관리자 모니터링 경로

```
FastAPI (ai-service)
  GET /internal/clustering-reports/monitor
    → reports/ 폴더의 *_monitor.html 파일 목록 반환 (JSON)

  GET /internal/clustering-reports/monitor/{file_name}
    → {country_name}_monitor.html 파일 내용 반환 (HTML)

Spring Boot
  GET /api/admin/clustering-reports/monitor         → ai-service로 프록시
  GET /api/admin/clustering-reports/monitor/{fileName} → ai-service로 프록시

Next.js BFF
  GET /api/bff/admin/clustering-reports/monitor
  GET /api/bff/admin/clustering-reports/monitor/{fileName}

관리자 페이지 (AdminClusteringReportsPanel.tsx)
  탭: "클러스터링 리포트" | "🌡️ HOT SCORE 모니터"
  모니터 탭: 국가별 사이드바 → 선택 시 iframe으로 HTML 렌더링
```

> 관리자 API는 JWT에서 `ADMIN` role 확인 후 접근 허용

---

## 8. 파이프라인 실행 조건 및 종료 분기

| 상황 | 처리 |
|------|------|
| 새 기사 < 10건 | 파이프라인 전체 중단 (return None) |
| 국가별 기사 < 5건 | 해당 국가 건너뜀 |
| 미배정 기사 < 10건 | 신규 이슈 생성 없이 TOP 10 스냅샷 저장 후 다음 국가로 |
| 유효 클러스터(≥3건) 없음 | 신규 이슈 생성 없이 TOP 10 스냅샷 저장 후 다음 국가로 |
| 예외 발생 | `conn.rollback()` 후 예외 재발생 |

각 국가 처리가 끝나는 모든 경로에서 `generate_monitor_html()`이 호출된다 (try-except로 감싸져 있어 실패해도 파이프라인 중단 없음).

---

## 9. 관련 주요 파일 위치

| 역할 | 파일 경로 |
|------|-----------|
| 파이프라인 메인 | `apps/ai-service/app/clustering/clustering_service.py` |
| DB 레포지토리 | `apps/ai-service/app/db/repos/issue_repo.py` |
| 모니터 HTML 생성 | `apps/ai-service/app/clustering/monitor.py` |
| FastAPI 라우터 | `apps/ai-service/app/api/clustering_reports.py` |
| 백엔드 컨트롤러 | `apps/backend/.../admin/controller/ClusteringReportAdminController.java` |
| 백엔드 서비스 | `apps/backend/.../admin/service/ClusteringReportAdminService.java` |
| BFF 라우트 (리스트) | `apps/frontend/src/app/api/bff/admin/clustering-reports/monitor/route.ts` |
| BFF 라우트 (파일) | `apps/frontend/src/app/api/bff/admin/clustering-reports/monitor/[fileName]/route.ts` |
| 관리자 패널 | `apps/frontend/src/features/admin/components/AdminClusteringReportsPanel.tsx` |
| Flyway 마이그레이션 | `apps/backend/src/main/resources/db/migration/V20260525100000__add_inactive_issue_status.sql` |
| 모니터 HTML 출력 위치 | `apps/ai-service/reports/{country_name}_monitor.html` |
| 모니터 JSON 누적 저장 | `apps/ai-service/reports/{country_name}_monitor.json` |
