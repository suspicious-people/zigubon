파이프라인 시나리오

  run_pipeline()은 수집부터 클러스터링까지 한번에 하는 함수로, 2시간마다
  실행.

  - collect_run()              : 수집 + 임베딩 (articles 테이블 저장)
  - run_clustering_pipeline()  : 점진적 클러스터링 (issues / issue_articles 저장)

  ---
  12시 (아무 데이터 없는 상태)

  - [데이터 수집] 데이터 처음으로 수집
      - 크롤러(korea/japan/usa/arab.py)가 RSS·스크래핑으로 기사 수집
      - DB: articles 테이블에 INSERT

  - [임베딩]
      - Qwen3 다국어 임베딩 모델(1024차원) → articles.embedding 저장
      - 이미 임베딩 있는 기사는 캐시 재사용

  - [클러스터링] HAC 방식 (build_issue_clusters)
      - 전처리 후 국가별(ko/ja/en/ar)로 분리
      - 국가당 최소 5건 미달이면 스킵
      - 전체 새 기사 10건 미달이면 파이프라인 중단
      - 2단계 HAC (cluster_builder.py — _run_hac):
          1단계 SUB: AgglomerativeClustering(average linkage, euclidean)
                     언어별 sub_threshold (L2 정규화 후 euclidean):
                       ko/ja: 0.65  (cosine_sim ≈ 0.79)
                       en:    0.65
                       ar:    0.65
          2단계 ROOT: SUB centroid 기반 루즈하게 합치기
                     언어별 root_threshold:
                       ko/ja: 0.90  (cosine_sim ≈ 0.60)
                       en:    0.80  (cosine_sim ≈ 0.68)
                       ar:    0.85  (cosine_sim ≈ 0.64)
      - article_count ≥ 3인 ROOT만 유효 이슈로 처리

  - [ROOT 군집 결정] 덴드로그램에서 threshold로 결정 (예: a1, a2, a3)
      - 각 ROOT는 ClusterResult(topic_id, rank, article_indices) 형태
      - 최대 Top 10 ROOT 처리

    - [이슈명 생성] ROOT 군집 이름 생성 → DB 저장 (issues 테이블)
        - Gemini: centroid에 가장 가까운 기사 제목 Top 10 → summarize_all_issues()
        - 폴백 기준: 생성된 제목 중 한국어 없는 비율 > 50% → 3초 후 재시도
        - 최종 폴백: "{국가명} {카테고리} 이슈" (중복 방지 suffix 붙임)
        - DB: issues (issue_type='ROOT', title_ko, pipeline_run_id, hot_score=전체기사수)

  - [GNews 보강] 신규 이슈 기사 수 보강
      - issue.article_count < 25인 이슈에 한해 GNews API로 추가 검색
      - 검색어: Gemini가 생성한 search_query (없으면 기사 제목 앞 8단어)
      - 필터: root centroid와 cosine_sim ≥ 0.75인 기사만 채택
      - DB: articles + issue_articles 에 추가 저장

  - [SUB 군집 결정] 각 ROOT 안에서 threshold로 결정 (예: a1-1, a1-2, ...)
      - build_sub_clusters: HAC(average linkage, cosine distance, distance_threshold=0.35)
        (cosine_sim ≥ 0.65 수준 — ROOT보다 타이트하게 같은 관점·보도 각도로 묶음)
      - 기사 4건 미만 ROOT는 SUB 없이 단일 그룹(0번)으로 처리
      - SUB 결과 ≥ 2건 클러스터만 유효, 최대 10개 SUB

    - [이슈명 생성] SUB 군집 이름 생성 → DB 저장
        - Gemini: root_title 컨텍스트 포함해 summarize_all_issues(root_title=…)
        - DB: issues (issue_type='SUB', parent_id=root_id)
        - issue_articles: 기사는 ROOT + SUB 양쪽에 모두 INSERT
          (검색 편의상 ROOT 소속도 동시에 기록)

  - [TOP 10 스냅샷 저장 + pipeline_run_id 반영]
      - save_top_issues_snapshot: hot_score 기준 상위 10개 → pipeline_run_top_issues INSERT
      - refresh_top_issues_pipeline_run: TOP 10 이슈의 pipeline_run_id를 현재 run으로 갱신
        (백엔드 WHERE issues.pipeline_run_id = :run 조건에 항상 TOP 10이 잡히도록 보장)
      - conn.commit() (국가별 독립 커밋)

  ---
  2시 (이후 매 2시간 수집)

  - [데이터 수집] 새 기사 수집 (articles 테이블)
  - [임베딩] 신규 기사만 임베딩, 기존은 캐시 재사용

  - [pipeline_run_id 선반영] bulk_decay_active_issues
      - 최근 7일 내 활성 ROOT 이슈 전체를
        hot_score = 0.63 × article_count 로 초기화 + pipeline_run_id를 현재 run으로 SET
      - 이번 run에서 새 기사 없어도 Top 10 후보 유지됨
      - 이전 run의 신규 가산분(0.37 × N)이 자연스럽게 감쇄됨
      - DB: UPDATE issues SET hot_score = 0.63*article_count, pipeline_run_id = %s
            WHERE issue_type='ROOT' AND last_detected_at >= NOW()-7days AND embedding IS NOT NULL

  - [데이터 배정] _assign_to_existing_issues (순서 중요)
      - 새 기사 임베딩과 활성 ROOT centroid(embedding) 간 cosine_similarity 행렬 계산
      - 언어별 assign_threshold:
          ko: 0.80   ja: 0.80   en: 0.70   ar: 0.75   (기타: 0.75)
      a. 새 기사를 ROOT centroid와 비교
          - 최고 유사도 ≥ assign_threshold → 해당 ROOT에 배정(assigned_map)
          - 미달 → unassigned (others)
      b. ROOT에 배정된 기사: 해당 ROOT의 SUB centroid와 비교
          - sub_assign_threshold = 0.75 이상 → 해당 SUB에 배정
          - 미달 → ROOT에 직접 배정 (SUB 없이)
      c. 배정된 기사는 issue_articles INSERT (pipeline_run_id 포함)
      d. ROOT centroid 업데이트: 가중 평균 — (old_emb×old_cnt + Σnew_embs) / new_cnt

  - [기존 이슈 hot_score 갱신] update_root_issue_after_increment
      hot_score = 0.63 × (업데이트 후 전체 기사 수) + 0.37 × (이번 run 신규 기사 수)
      DB: UPDATE issues SET embedding, article_count, hot_score, last_detected_at, pipeline_run_id

  - [재클러스터링 여부 결정] δsize = 10
      - others ≥ 10건이면:
          - 미배정 기사들만 대상으로 HAC 클러스터링 → 새 ROOT 군집 생성 (b1, b2, ...)
            (동일한 2단계 HAC, 언어별 threshold 동일 적용, 최소 20건 필요)
          - 새 ROOT의 SUB도 생성 (b1-1, b1-2, ...)
          - [이슈명 생성] Gemini → 새 군집 이름 생성 → DB 저장
          - [GNews 보강] article_count < 25인 신규 이슈에 적용
          - hot_score = float(len(cur_arts))  (전체 = 신규이므로 0.63+0.37=1 등가)
      - others < 10건이면:
          - 추가 군집 만들지 않음
          - 기존 이슈에 배정된 것만 반영

  - [TOP 10 결정] 매 run 종료 후 (국가별 커밋 직전)
      - save_top_issues_snapshot: 최근 7일 내 활성 ROOT 이슈 전체를 hot_score 기준 정렬 → 상위 10개 스냅샷
        (NULLIF(BTRIM(title_ko),'') IS NOT NULL — 제목 없는 이슈 제외)
      - refresh_top_issues_pipeline_run: TOP 10 이슈의 pipeline_run_id → 현재 run으로 갱신
      - others ≥ 10건이면: 기존 이슈 + 신규 이슈 포함해서 재정렬
      - others < 10건이면: 기존 이슈만, 이번 run에서 새 기사 받은 이슈는
        hot_score 올라가고 없는 이슈는 0.63×누적 값 유지 → 재정렬

  ---
  hot_score 계산 방식

  [기존 이슈 — 새 기사 배정 시]
  hot_score = 0.63 × (업데이트 후 전체 기사 수) + 0.37 × (이번 run 신규 기사 수)
  예) 기존 20건 이슈에 이번 run에 5건 추가 → 0.63×25 + 0.37×5 = 15.75 + 1.85 = 17.60

  [기존 이슈 — 이번 run 새 기사 없을 시]
  hot_score = 0.63 × 누적 기사 수  (run 시작 시 bulk_decay로 초기화된 값 그대로 유지)
  예) 누적 20건 → 0.63×20 = 12.60

  [신규 이슈 — HAC로 방금 생성]
  hot_score = 전체 기사 수  (전체 = 신규이므로 가중치 합 0.63+0.37=1 적용)
  예) GNews 보강 후 18건 → hot_score = 18.0

  누적 기사가 많을수록 기본 점수가 높고, 이번 run에 새 기사가 많이 들어올수록 추가 점수가 붙는 구조.
  매 run마다 0.63 감쇄로 인해 새 기사 없는 이슈는 자연스럽게 순위가 낮아짐.

  ---
  핵심 포인트

  배정 순서    : ROOT 먼저(cosine_sim ≥ 언어별 threshold) → 통과하면 SUB 비교(≥ 0.75)
  HAC 방식    : 2단계 — SUB 타이트(0.65) → ROOT 루즈(언어별 0.80~0.90), average linkage
  Top 10 기준 : 최근 7일 내 활성 ROOT 이슈 중 hot_score 높은 10개 (pipeline_run_top_issues 스냅샷)
  이슈 소멸   : 7일 동안 새 기사 없으면 자동으로 배정 대상 + Top 10 후보에서 제외
  close 로직  : 별도 없음 (자연스럽게 Top 10에서 밀려남)
  커밋 단위   : 국가별 독립 커밋 (한 국가 실패해도 다른 국가에 영향 없음)

  ---
  주요 함수-DB 매핑

  run_clustering_pipeline()         clustering_service.py  전체 증분 파이프라인 진입점
  build_issue_clusters()            cluster_builder.py     2단계 HAC 수행
  _assign_to_existing_issues()      clustering_service.py  기존 ROOT에 새 기사 배정
  build_sub_clusters()              clustering_service.py  ROOT 내 SUB HAC
  bulk_decay_active_issues()        issue_repo.py          run 시작 시 전체 활성 이슈 decay
  update_root_issue_after_increment() issue_repo.py        배정된 ROOT centroid/score 갱신
  update_sub_issue_after_increment() issue_repo.py         배정된 SUB centroid 갱신
  save_top_issues_snapshot()        issue_repo.py          pipeline_run_top_issues 스냅샷
  refresh_top_issues_pipeline_run() issue_repo.py          TOP10 이슈 pipeline_run_id 갱신
  get_new_articles_for_incremental() article_repo.py       issue_articles에 없는 새 기사 조회
