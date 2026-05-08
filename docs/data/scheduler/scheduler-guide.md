# 스케줄러 동작 이해 가이드

## 1. 언제 실행되나요?

`cron, minute=0` 설정 = **매 정각**에 실행됩니다.

```
1:00, 2:00, 3:00, 4:00 ...
```

---

## 2. 아무것도 안 해도 자동으로 돌아가나요?

**네.** FastAPI 서버가 켜져 있는 동안은 자동으로 실행됩니다.

```
서버 ON  → 스케줄러 시작 → 매 정각 파이프라인 자동 실행
서버 OFF → 스케줄러 멈춤
```

서버를 끄면 스케줄러도 같이 꺼집니다. 다시 켜면 다음 정각에 실행됩니다.

---

## 3. 실행되면 무슨 일이 일어나나요?

pipeline_runs 테이블에 레코드 1개만 생성되고, 수집~클러스터링 전 과정이 하나의 run_id로 묶입니다.

```
pipeline.py (run_id 하나 생성)
  │
  ├── ① collect_articles.run(run_id)
  │     - 4개국 뉴스 수집 (일본/한국/미국/아랍 병렬)
  │     - DB articles 테이블에 RAW 상태로 저장
  │
  └── ② run_clustering_pipeline(run_id)
        - DB에서 RAW 기사 읽기
        - 임베딩 생성 (sentence-transformers)
        - 1차 클러스터링 (BERTopic + HDBSCAN) → ROOT 이슈 생성
        - Gemini로 이슈 이름 생성
        - GNews 보강 수집 (ROOT 이슈 기사 50개 미만인 경우)
        - 2차 클러스터링 (DBSCAN) → SUB 이슈 생성
        - DB issues, articles 테이블 업데이트
        - pipeline_runs 레코드 COMPLETED 업데이트
```

수집이 실패하면 클러스터링은 건너뛰고 FAILED 처리됩니다.

---

## 4. 로그로 진행 상황 확인

서버 시작 시:
```
[scheduler] 파이프라인 스케줄러 시작 (매 정각 실행)
```

파이프라인 실행 시 단계별 로그:
```
[pipeline] 전체 파이프라인 시작
[pipeline] pipeline_run_id=1 생성

# 수집 단계
[job:collect] 시작
[job:collect] pipeline_run_id=1 사용 (파이프라인 통합)
[job:collect] DB 저장 완료: 597건 신규 / 0건 중복 skip
[pipeline] 수집 완료 (5분 12초)

# 클러스터링 단계
[pipeline] 비동기 통합 파이프라인 시작
[1단계] RAW 기사 597건 로드 완료
[2단계] 임베딩 생성 시작 (국가별)
[2단계] 임베딩 생성 완료
[3단계] 1차 클러스터링 시작 (BERTopic + HDBSCAN)
[3단계] 1차 클러스터링 완료
[4단계] [ko] ROOT 이슈 이름 생성 중 (Gemini) — 10개
[4단계] [ko] ROOT 이슈 이름 생성 완료
[5단계] [ko] GNews 보강 수집 완료
[6단계] [ko] 2차 클러스터링 + DB 저장 시작 (DBSCAN)
[6단계] [ko] 2차 클러스터링 + DB 저장 완료 — 기사 87건 업데이트
# ... ja, ar, en 동일 반복

[pipeline] 클러스터링 완료 (3분 5초)
[pipeline] 전체 완료 — pipeline_run_id=1 (총 8분 17초)
```

1시간 이상 걸릴 경우 `총 1시간 3분 45초` 형식으로 표시됩니다.

---

## 5. 테스트 방법

### 방법 A — 특정 분(minute)으로 임시 변경 (권장)

지금 시각이 14:37이라면 `main.py`에서 `minute=38`로 바꾸고 서버 시작.
1분 후 자동 실행됩니다. 확인 후 반드시 `minute=0`으로 되돌립니다.

```python
# main.py — 테스트할 때만
scheduler.add_job(run_pipeline, "cron", minute=38, id="pipeline")
#                                        ^^^^^^^^ 현재 분 + 1
```

### 방법 B — 수동 직접 실행 (스케줄러 없이)

```bash
# apps/ai-service 디렉토리에서

# 수집만
C:/Users/SSAFY/miniforge3/python.exe -m app.jobs.collect_articles

# 클러스터링만 (RAW 데이터 있을 때)
C:/Users/SSAFY/miniforge3/python.exe -m app.clustering.clustering_service
```

---

## 6. 관련 파일

| 파일 | 역할 |
|---|---|
| `app/main.py` | 스케줄러 등록 (lifespan, 매 정각 cron) |
| `app/jobs/pipeline.py` | 단일 run_id로 수집 → 클러스터링 통합 실행 |
| `app/jobs/collect_articles.py` | 수집 job (run_id 외부 주입 지원) |
| `app/clustering/clustering_service.py` | 1차/2차 클러스터링 job (run_id 외부 주입 지원) |
| `app/db/repos/pipeline_run_repo.py` | pipeline_runs 테이블 CRUD |
