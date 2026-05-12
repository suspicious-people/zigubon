C:\Users\SSAFY\miniforge3\python.exe C:\seomiyoung\third_project\S14P31A406\apps\ai-service\app\jobs\pipeline.py 
2026-05-11 17:21:47,357 [INFO] [pipeline] 전체 파이프라인 시작
2026-05-11 17:21:47,407 [INFO] [pipeline] pipeline_run_id=13 생성
2026-05-11 17:21:47,408 [INFO] [job:collect] 시작
2026-05-11 17:21:47,408 [INFO] [job:collect] pipeline_run_id=13 사용 (파이프라인 통합)
2026-05-11 17:21:48,708 [INFO] [korea] 정치(100) 섹션 진입 중...
2026-05-11 17:21:48,713 [INFO] [korea] 경제(101) 섹션 진입 중...
2026-05-11 17:21:48,725 [INFO] [korea] 사회(102) 섹션 진입 중...
2026-05-11 17:21:48,745 [INFO] [korea] 생활/문화(103) 섹션 진입 중...
2026-05-11 17:21:48,759 [INFO] [korea] IT/과학(105) 섹션 진입 중...
2026-05-11 17:21:48,770 [INFO] [usa] CNN Politics 섹션 진입 중...
2026-05-11 17:21:48,787 [INFO] [usa] CNN Business 섹션 진입 중...
2026-05-11 17:21:48,794 [INFO] [usa] CNN Health 섹션 진입 중...
2026-05-11 17:21:48,809 [INFO] [usa] CNN Entertainment 섹션 진입 중...
2026-05-11 17:21:48,815 [INFO] [usa] CNN Tech 섹션 진입 중...
2026-05-11 17:21:48,846 [INFO] [usa] CNN Science 섹션 진입 중...
2026-05-11 17:21:48,961 [INFO] [japan] 국내 수집 시작
2026-05-11 17:21:48,972 [INFO] [japan] 경제 수집 시작
2026-05-11 17:21:48,978 [INFO] [japan] IT 수집 시작
2026-05-11 17:21:48,996 [INFO] [japan] 과학 수집 시작
2026-05-11 17:21:49,015 [INFO] [japan] 엔터 수집 시작
2026-05-11 17:21:49,033 [INFO] [japan] 스포츠 수집 시작
2026-05-11 17:21:49,044 [INFO] [japan] 라이프 수집 시작
2026-05-11 17:21:49,054 [INFO] [japan] 지역 수집 시작
2026-05-11 17:21:49,345 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=general&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:51,275 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=nation&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:51,849 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=business&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:52,311 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=technology&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:52,833 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=entertainment&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:53,165 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=sports&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:53,512 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=science&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:53,840 [INFO] HTTP Request: GET https://gnews.io/api/v4/top-headlines?lang=ar&country=sa&topic=health&max=100&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:21:53,903 [INFO] [arab] 완료: 749건 (8개 카테고리)
2026-05-11 17:21:53,903 [INFO] [collect] 사우디아라비아 749건 (소요: 5초)
2026-05-11 17:22:07,506 [INFO] [japan] 스포츠 URL 54건 → 본문 크롤링
2026-05-11 17:22:10,390 [INFO] [japan] 경제 URL 53건 → 본문 크롤링
2026-05-11 17:22:13,693 [INFO] [japan] 라이프 URL 43건 → 본문 크롤링
2026-05-11 17:22:14,136 [INFO] [japan] 지역 URL 54건 → 본문 크롤링
2026-05-11 17:22:14,464 [INFO] [japan] IT URL 51건 → 본문 크롤링
2026-05-11 17:22:17,372 [INFO] [japan] 엔터 URL 55건 → 본문 크롤링
2026-05-11 17:22:22,526 [INFO] [japan] 과학 URL 49건 → 본문 크롤링
2026-05-11 17:22:22,618 [INFO] [japan] 국내 URL 54건 → 본문 크롤링
2026-05-11 17:28:14,161 [INFO]    ✅ 정치 60건 확보 완료
2026-05-11 17:28:34,915 [INFO]    ✅ IT/과학 60건 확보 완료
2026-05-11 17:28:40,895 [INFO]    ✅ 사회 60건 확보 완료
2026-05-11 17:28:42,250 [INFO]    ✅ 생활/문화 60건 확보 완료
2026-05-11 17:28:46,946 [INFO]    ✅ 경제 60건 확보 완료
2026-05-11 17:28:47,985 [INFO] [collect] 한국 300건 (소요: 6분 59초)
2026-05-11 17:30:50,099 [INFO] [japan] 완료: 413건
2026-05-11 17:30:50,099 [INFO] [collect] 일본 413건 (소요: 9분 1초)
2026-05-11 17:31:08,986 [INFO] [collect] 미국 151건 (소요: 9분 20초)
2026-05-11 17:31:11,097 [INFO] [collect] 전체 1613건 | 총 소요: 9분 23초
2026-05-11 17:31:11,107 [INFO] [preprocess] 1613 → 중복제거 1556 → 단문제거 1556
2026-05-11 17:31:11,128 [INFO] [job:collect] 전체 수집 1556건 — DB 저장 시작
2026-05-11 17:31:19,879 [INFO] [job:collect] DB 저장 완료: 547건 신규 / 1009건 중복 skip
2026-05-11 17:31:19,879 [INFO] [job:collect] jp: 395건
2026-05-11 17:31:19,879 [INFO] [job:collect] sa: 749건
2026-05-11 17:31:19,879 [INFO] [job:collect] kr: 270건
2026-05-11 17:31:19,879 [INFO] [job:collect] us: 142건
2026-05-11 17:31:19,888 [INFO] [pipeline] 수집 완료 (9분 32초)
2026-05-11 17:31:19,888 [INFO] [pipeline] 비동기 통합 파이프라인 시작
2026-05-11 17:31:19,936 [INFO] [article_repo] 클러스터링 범위: pipeline_run_id=10 (2026-05-10 21:00) 이후 수집분 (최근 6개 파이프라인)
2026-05-11 17:31:19,937 [INFO]   포함 파이프라인 1: id=12 (2026-05-11 07:14)
2026-05-11 17:31:19,937 [INFO]   포함 파이프라인 2: id=5 (2026-05-11 01:00)
2026-05-11 17:31:19,937 [INFO]   포함 파이프라인 3: id=2 (2026-05-11 00:00)
2026-05-11 17:31:19,937 [INFO]   포함 파이프라인 4: id=1 (2026-05-10 23:00)
2026-05-11 17:31:19,937 [INFO]   포함 파이프라인 5: id=11 (2026-05-10 22:00)
2026-05-11 17:31:19,937 [INFO]   포함 파이프라인 6: id=10 (2026-05-10 21:00)
2026-05-11 17:31:20,137 [INFO] [article_repo] 파이프라인 6회차 범위 내 RAW 기사 1103건 로드 완료
2026-05-11 17:31:20,138 [INFO] [1단계] RAW 기사 1103건 로드 완료
2026-05-11 17:31:20,157 [INFO] [preprocess] 1103 → 중복제거 1103 → 단문제거 1103
2026-05-11 17:31:20,190 [INFO] [2단계] 임베딩 생성 시작 (국가별)
2026-05-11 17:31:20,192 [INFO] [embedder] 모델 로딩 중 (최초 1회, 약 400MB)...
2026-05-11 17:31:22,121 [INFO] Use pytorch device_name: cuda
2026-05-11 17:31:22,122 [INFO] Load pretrained SentenceTransformer: paraphrase-multilingual-MiniLM-L12-v2
2026-05-11 17:31:28,804 [INFO] [embedder] 모델 로딩 완료
2026-05-11 17:31:28,804 [INFO] [embedder] 임베딩 생성: 382건
Batches: 100%|██████████| 12/12 [00:02<00:00,  5.18it/s]
2026-05-11 17:31:31,157 [INFO] [embedder] 완료 — shape: (382, 384)
2026-05-11 17:31:31,157 [INFO] [embedder] 임베딩 생성: 357건
Batches: 100%|██████████| 12/12 [00:01<00:00, 10.61it/s]
2026-05-11 17:31:32,338 [INFO] [embedder] 완료 — shape: (357, 384)
2026-05-11 17:31:32,339 [INFO] [embedder] 임베딩 생성: 312건
Batches: 100%|██████████| 10/10 [00:01<00:00,  9.38it/s]
2026-05-11 17:31:33,453 [INFO] [embedder] 완료 — shape: (312, 384)
2026-05-11 17:31:33,454 [INFO] [embedder] 임베딩 생성: 52건
Batches: 100%|██████████| 2/2 [00:00<00:00, 10.05it/s]
2026-05-11 17:31:33,682 [INFO] [embedder] 완료 — shape: (52, 384)
2026-05-11 17:31:33,682 [INFO] [2단계] 임베딩 생성 완료 (소요: 13초)
2026-05-11 17:31:33,682 [INFO] [3단계] 1차 클러스터링 시작 (BERTopic + HDBSCAN)
2026-05-11 17:31:33,683 [INFO] [cluster] 일본(ja/ja) 분석 시작: 382건
2026-05-11 17:31:48,464 [INFO] [cluster-metric] 일본 | 전체 382건 | 클러스터 14개 | 노이즈 62건(16.2%) | Silhouette 0.529
2026-05-11 17:31:48,464 [INFO] [cluster] 한국(ko/ko) 분석 시작: 357건
2026-05-11 17:31:49,488 [INFO] [cluster-metric] 한국 | 전체 357건 | 클러스터 13개 | 노이즈 54건(15.1%) | Silhouette 0.479
2026-05-11 17:31:49,488 [INFO] [cluster] 사우디아라비아(ar/ar) 분석 시작: 312건
2026-05-11 17:31:50,492 [INFO] [cluster-metric] 사우디아라비아 | 전체 312건 | 클러스터 17개 | 노이즈 101건(32.4%) | Silhouette 0.595
2026-05-11 17:31:50,492 [INFO] [cluster] 미국(en/en) 분석 시작: 52건
2026-05-11 17:31:50,772 [INFO] [cluster-metric] 미국 | 전체 52건 | 클러스터 8개 | 노이즈 7건(13.5%) | Silhouette 0.385

==================================================
🚀 국가별 핫 이슈 분석 결과 (Top 10)
==================================================
                                     일본                            한국                                      사우디아라비아                                                  미국
          1위: me 2026 さん 2025年 映画 (76건) 1위: 후보 민주당 11일 국민의힘 그는 (143건)      1위: الخلايا الدم تناول بشكل دراسة (23건) 1위: trump president administration 2025 court (11건)
        2위: 15 大相撲夏場所 両国国技館 gr 撮影 (58건)    2위: sk 코스피 etf 상승 국내 (32건)        2위: إيران هرمز المتحدة إن الحرب (19건)                     2위: her them shot risk re (10건)
   3위: fan gazoo テスラ watch racing (27건)  3위: 연구팀은 연구 교수는 아니라 분석 (27건)       3위: 52 العملية التوأم جنيه الملك (19건)               3위: mars life earth team science (6건)
        4위: mr サンデー その後 tbsテレビ 連載 (25건) 4위: 나무호 hmm 호르무즈 공격 비행체 (18건)     4위: بن النماذج المملكة محمد الطلاب (18건)             4위: york city tax public bathrooms (5건)
   5위: rkb毎日放送 ロイター １１日 例えば 画像で見る (23건)      5위: ai 기업 보안 도로 모델 (13건)     5위: سنة بل الدراسة الباحثون القهوة (15건)             5위: oil prices global supply price (4건)
       6위: 週刊文春 問題 prime たとえば 電子版 (23건)  6위: 전기차 자율주행 주행 배터리 차량 (12건)          6위: القطط بل غزة الفيلم مسلسل (14건)  6위: anthropic strikes military iranian forces (3건)
       7위: 価格 yahoo 10 5月25日 おいしい (17건)    7위: ai 지구 아니라 한국 때문에 (11건)   7위: مدريد ريال برشلونة النادي الفريق (13건)                   7위: west uk my jewish videos (3건)
   8위: 参考文献 出典 jaxa of 宇宙航空研究開発機構 (15건)  8위: 갤럭시 삼성 ai sds 스마트폰 (10건) 8위: الهلال مباراة كأس الزمالك المباراة (13건)                 8위: season show her brand star (3건)
  9위: rab青森放送 cbcテレビ 名古屋 10日 ユニーク (13건)  9위: 부동산 비거주 실거주 정부가 양도세 (9건)      9위: الحرارة درجة يشمل البحر درجات (12건)                                                   -
10위: 文部科学省 media ところが 増加した そのためには (11건)   10위: 사이트 차단 명령을 불법 문체부 (9건)        10위: سعر الذهب ريال جنيها أسعار (11건)                                                   -
==================================================

2026-05-11 17:31:50,781 [INFO] [3단계] 1차 클러스터링 완료 (소요: 17초)
2026-05-11 17:31:50,787 [INFO] [4단계] [ja] ROOT 이슈 이름 생성 중 (Gemini) — 10개
2026-05-11 17:31:52,983 [INFO] [4단계] [ja] ROOT 이슈 이름 생성 완료 (소요: 2초)
2026-05-11 17:31:52,983 [INFO] [5단계] [ja] GNews 보강 수집 시작 (병렬)
2026-05-11 17:31:52,997 [INFO] [GNews] 'グローバルワーク Tシャツ' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,031 [INFO] [GNews] '大学生 死亡 事件' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,046 [INFO] [GNews] 'カヤバ 株主' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,067 [INFO] [GNews] '副首都 構想' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,088 [INFO] [GNews] 'セブンイレブン 新商品' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,105 [INFO] [GNews] '米軍 イラン タンカー' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,124 [INFO] [GNews] '女川2号機 運転' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:53,141 [INFO] [GNews] '韓国語 学習者数' 키워드로 추가 보강 수집 시작 (lang: ja, country: jp)
2026-05-11 17:31:54,034 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E5%A5%B3%E5%B7%9D2%E5%8F%B7%E6%A9%9F+%E9%81%8B%E8%BB%A2&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,076 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E9%9F%93%E5%9B%BD%E8%AA%9E+%E5%AD%A6%E7%BF%92%E8%80%85%E6%95%B0&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,082 [INFO] [GNews] '韓国語 学習者数' 관련 기사 0건 추가 수집 완료
2026-05-11 17:31:54,134 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E3%82%AB%E3%83%A4%E3%83%90+%E6%A0%AA%E4%B8%BB&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,168 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E5%89%AF%E9%A6%96%E9%83%BD+%E6%A7%8B%E6%83%B3&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,196 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E5%A4%A7%E5%AD%A6%E7%94%9F+%E6%AD%BB%E4%BA%A1+%E4%BA%8B%E4%BB%B6&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,206 [INFO] [GNews] '女川2号機 運転' 관련 기사 2건 추가 수집 완료
2026-05-11 17:31:54,319 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E3%82%B0%E3%83%AD%E3%83%BC%E3%83%90%E3%83%AB%E3%83%AF%E3%83%BC%E3%82%AF+T%E3%82%B7%E3%83%A3%E3%83%84&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,381 [INFO] [GNews] '副首都 構想' 관련 기사 7건 추가 수집 완료
2026-05-11 17:31:54,382 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E7%B1%B3%E8%BB%8D+%E3%82%A4%E3%83%A9%E3%83%B3+%E3%82%BF%E3%83%B3%E3%82%AB%E3%83%BC&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,422 [INFO] [GNews] '大学生 死亡 事件' 관련 기사 7건 추가 수집 완료
2026-05-11 17:31:54,469 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%E3%82%BB%E3%83%96%E3%83%B3%E3%82%A4%E3%83%AC%E3%83%96%E3%83%B3+%E6%96%B0%E5%95%86%E5%93%81&lang=ja&country=jp&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:31:54,597 [INFO] [GNews] 'カヤバ 株主' 관련 기사 23건 추가 수집 완료
2026-05-11 17:31:54,744 [INFO] [GNews] 'グローバルワーク Tシャツ' 관련 기사 14건 추가 수집 완료
2026-05-11 17:31:54,988 [INFO] [GNews] '米軍 イラン タンカー' 관련 기사 28건 추가 수집 완료
2026-05-11 17:31:55,292 [INFO] [GNews] 'セブンイレブン 新商品' 관련 기사 50건 추가 수집 완료
2026-05-11 17:31:55,292 [INFO] [5단계] [ja] GNews 보강 완료 — +131건 (소요: 2초)
2026-05-11 17:31:55,292 [INFO] [6단계] [ja] 2차 클러스터링 + DB 저장 시작 (DBSCAN)
2026-05-11 17:31:55,303 [INFO] [sub-cluster-metric] 전체 76건 | SUB 6개 | 노이즈 48건(63.2%) | Silhouette 0.233
2026-05-11 17:31:57,311 [INFO] [sub-cluster-metric] 전체 58건 | SUB 6개 | 노이즈 38건(65.5%) | Silhouette 0.330
2026-05-11 17:31:59,466 [INFO] [preprocess] 14 → 중복제거 14 → 단문제거 14
2026-05-11 17:31:59,466 [INFO] [embedder] 임베딩 생성: 14건
Batches: 100%|██████████| 1/1 [00:00<00:00,  1.01it/s]
2026-05-11 17:32:00,457 [INFO] [embedder] 완료 — shape: (14, 384)
2026-05-11 17:32:00,459 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:00,461 [INFO] [sub-cluster-metric] 전체 27건 | SUB 1개 | 노이즈 25건(92.6%) | Silhouette nan
2026-05-11 17:32:01,907 [INFO] [preprocess] 7 → 중복제거 7 → 단문제거 7
2026-05-11 17:32:01,907 [INFO] [embedder] 임베딩 생성: 7건
Batches: 100%|██████████| 1/1 [00:00<00:00,  9.60it/s]
2026-05-11 17:32:02,018 [INFO] [embedder] 완료 — shape: (7, 384)
2026-05-11 17:32:02,019 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:02,023 [INFO] [sub-cluster-metric] 전체 25건 | SUB 3개 | 노이즈 19건(76.0%) | Silhouette 0.434
2026-05-11 17:32:03,535 [INFO] [preprocess] 23 → 중복제거 23 → 단문제거 23
2026-05-11 17:32:03,535 [INFO] [embedder] 임베딩 생성: 23건
Batches: 100%|██████████| 1/1 [00:00<00:00,  3.51it/s]
2026-05-11 17:32:03,826 [INFO] [embedder] 완료 — shape: (23, 384)
2026-05-11 17:32:03,827 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:03,830 [INFO] [sub-cluster-metric] 전체 23건 | SUB 4개 | 노이즈 14건(60.9%) | Silhouette 0.437
2026-05-11 17:32:05,199 [INFO] [preprocess] 7 → 중복제거 7 → 단문제거 7
2026-05-11 17:32:05,200 [INFO] [embedder] 임베딩 생성: 7건
Batches: 100%|██████████| 1/1 [00:00<00:00, 27.34it/s]
2026-05-11 17:32:05,240 [INFO] [embedder] 완료 — shape: (7, 384)
2026-05-11 17:32:05,241 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:05,243 [INFO] [sub-cluster-metric] 전체 23건 | SUB 6개 | 노이즈 8건(34.8%) | Silhouette 0.604
2026-05-11 17:32:07,252 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:07,253 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  5.16it/s]
2026-05-11 17:32:07,648 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:07,661 [INFO]     -> [필터링] 50개 중 2개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:07,664 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:07,677 [INFO]     -> [영속화 성공] 보강 기사 2건 DB 등록 완료
2026-05-11 17:32:07,680 [INFO] [sub-cluster-metric] 전체 19건 | SUB 2개 | 노이즈 15건(78.9%) | Silhouette 0.658
2026-05-11 17:32:08,975 [INFO] [preprocess] 28 → 중복제거 28 → 단문제거 28
2026-05-11 17:32:08,976 [INFO] [embedder] 임베딩 생성: 28건
Batches: 100%|██████████| 1/1 [00:00<00:00, 12.92it/s]
2026-05-11 17:32:09,061 [INFO] [embedder] 완료 — shape: (28, 384)
2026-05-11 17:32:09,063 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:09,066 [INFO] [sub-cluster-metric] 전체 15건 | SUB 3개 | 노이즈 6건(40.0%) | Silhouette 0.647
2026-05-11 17:32:10,396 [INFO] [preprocess] 2 → 중복제거 2 → 단문제거 2
2026-05-11 17:32:10,396 [INFO] [embedder] 임베딩 생성: 2건
Batches: 100%|██████████| 1/1 [00:00<00:00, 54.47it/s]
2026-05-11 17:32:10,418 [INFO] [embedder] 완료 — shape: (2, 384)
2026-05-11 17:32:10,419 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:10,421 [INFO] [sub-cluster-metric] 전체 13건 | SUB 2개 | 노이즈 9건(69.2%) | Silhouette 0.560
2026-05-11 17:32:11,940 [INFO] [sub-cluster-metric] 전체 11건 | SUB 0개 | 노이즈 11건(100.0%) | Silhouette nan
2026-05-11 17:32:12,674 [INFO] [6단계] [ja] 2차 클러스터링 + DB 저장 완료 — ROOT 10개 / SUB 33개 / 기사 290건 (소요: 17초)
2026-05-11 17:32:12,674 [INFO] [pipeline] [ja] 전체 처리 완료 (소요: 21초)
2026-05-11 17:32:12,677 [INFO] [4단계] [ko] ROOT 이슈 이름 생성 중 (Gemini) — 10개
2026-05-11 17:32:16,942 [INFO] [4단계] [ko] ROOT 이슈 이름 생성 완료 (소요: 4초)
2026-05-11 17:32:16,943 [INFO] [5단계] [ko] GNews 보강 수집 시작 (병렬)
2026-05-11 17:32:16,943 [INFO] [GNews] '코스피 전망' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:16,961 [INFO] [GNews] '건강 질병' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:16,978 [INFO] [GNews] '외교 정책' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:16,993 [INFO] [GNews] 'AI 컴퓨팅' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:17,012 [INFO] [GNews] '전기차' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:17,025 [INFO] [GNews] '역사 과학' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:17,037 [INFO] [GNews] '삼성전자' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:17,050 [INFO] [GNews] '부동산' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:17,067 [INFO] [GNews] '개인정보' 키워드로 추가 보강 수집 시작 (lang: ko, country: kr)
2026-05-11 17:32:17,708 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EC%99%B8%EA%B5%90+%EC%A0%95%EC%B1%85&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,709 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EA%B0%9C%EC%9D%B8%EC%A0%95%EB%B3%B4&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,712 [INFO] [GNews] '외교 정책' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,712 [INFO] [GNews] '개인정보' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,716 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EC%82%BC%EC%84%B1%EC%A0%84%EC%9E%90&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,719 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EC%BD%94%EC%8A%A4%ED%94%BC+%EC%A0%84%EB%A7%9D&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,720 [INFO] [GNews] '삼성전자' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,721 [INFO] [GNews] '코스피 전망' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,721 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EC%A0%84%EA%B8%B0%EC%B0%A8&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,723 [INFO] [GNews] '전기차' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,724 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=AI+%EC%BB%B4%ED%93%A8%ED%8C%85&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,726 [INFO] [GNews] 'AI 컴퓨팅' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,730 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EA%B1%B4%EA%B0%95+%EC%A7%88%EB%B3%91&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,731 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EC%97%AD%EC%82%AC+%EA%B3%BC%ED%95%99&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,734 [INFO] [GNews] '건강 질병' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,734 [INFO] [GNews] '역사 과학' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:17,734 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%EB%B6%80%EB%8F%99%EC%82%B0&lang=ko&country=kr&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:17,737 [INFO] [GNews] '부동산' 관련 기사 1건 추가 수집 완료
2026-05-11 17:32:17,737 [INFO] [5단계] [ko] GNews 보강 완료 — +1건 (소요: 0초)
2026-05-11 17:32:17,737 [INFO] [6단계] [ko] 2차 클러스터링 + DB 저장 시작 (DBSCAN)
2026-05-11 17:32:17,743 [INFO] [sub-cluster-metric] 전체 143건 | SUB 4개 | 노이즈 30건(21.0%) | Silhouette 0.236
2026-05-11 17:32:19,220 [INFO] [sub-cluster-metric] 전체 32건 | SUB 2개 | 노이즈 8건(25.0%) | Silhouette 0.200
2026-05-11 17:32:20,432 [INFO] [sub-cluster-metric] 전체 27건 | SUB 2개 | 노이즈 22건(81.5%) | Silhouette 0.730
2026-05-11 17:32:21,764 [INFO] [sub-cluster-metric] 전체 18건 | SUB 1개 | 노이즈 6건(33.3%) | Silhouette nan
2026-05-11 17:32:22,889 [INFO] [sub-cluster-metric] 전체 13건 | SUB 2개 | 노이즈 8건(61.5%) | Silhouette 0.529
2026-05-11 17:32:24,075 [INFO] [sub-cluster-metric] 전체 12건 | SUB 1개 | 노이즈 10건(83.3%) | Silhouette nan
2026-05-11 17:32:25,075 [INFO] [sub-cluster-metric] 전체 11건 | SUB 1개 | 노이즈 7건(63.6%) | Silhouette nan
2026-05-11 17:32:26,079 [INFO] [sub-cluster-metric] 전체 10건 | SUB 2개 | 노이즈 1건(10.0%) | Silhouette 0.248
2026-05-11 17:32:27,430 [INFO] [preprocess] 1 → 중복제거 1 → 단문제거 1
2026-05-11 17:32:27,430 [INFO] [embedder] 임베딩 생성: 1건
Batches: 100%|██████████| 1/1 [00:00<00:00,  1.38it/s]
2026-05-11 17:32:28,161 [INFO] [embedder] 완료 — shape: (1, 384)
2026-05-11 17:32:28,162 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:28,164 [INFO] [sub-cluster-metric] 전체 9건 | SUB 2개 | 노이즈 1건(11.1%) | Silhouette 0.431
2026-05-11 17:32:29,545 [INFO] [sub-cluster-metric] 전체 9건 | SUB 1개 | 노이즈 5건(55.6%) | Silhouette nan
2026-05-11 17:32:31,236 [INFO] [6단계] [ko] 2차 클러스터링 + DB 저장 완료 — ROOT 10개 / SUB 18개 / 기사 284건 (소요: 13초)
2026-05-11 17:32:31,236 [INFO] [pipeline] [ko] 전체 처리 완료 (소요: 18초)
2026-05-11 17:32:31,241 [INFO] [4단계] [ar] ROOT 이슈 이름 생성 중 (Gemini) — 10개
2026-05-11 17:32:33,115 [INFO] [4단계] [ar] ROOT 이슈 이름 생성 완료 (소요: 1초)
2026-05-11 17:32:33,115 [INFO] [5단계] [ar] GNews 보강 수집 시작 (병렬)
2026-05-11 17:32:33,115 [INFO] [GNews] 'دهون البطن' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,130 [INFO] [GNews] 'مسيرات روسيا' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,144 [INFO] [GNews] 'الدولار مقابل الجنيه' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,156 [INFO] [GNews] 'تسجيل المقيمين' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,169 [INFO] [GNews] 'تأثير الاسم' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,181 [INFO] [GNews] 'الحالة الصحية' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,194 [INFO] [GNews] 'ريال مدريد' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,205 [INFO] [GNews] 'ديربي الرياض' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,224 [INFO] [GNews] 'الطقس السعودية' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:33,236 [INFO] [GNews] 'أسعار الذهب' 키워드로 추가 보강 수집 시작 (lang: ar, country: sa)
2026-05-11 17:32:34,141 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%A7%D9%84%D8%AF%D9%88%D9%84%D8%A7%D8%B1+%D9%85%D9%82%D8%A7%D8%A8%D9%84+%D8%A7%D9%84%D8%AC%D9%86%D9%8A%D9%87&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,144 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%A7%D9%84%D8%AD%D8%A7%D9%84%D8%A9+%D8%A7%D9%84%D8%B5%D8%AD%D9%8A%D8%A9&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,239 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%AA%D8%A3%D8%AB%D9%8A%D8%B1+%D8%A7%D9%84%D8%A7%D8%B3%D9%85&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,246 [INFO] [GNews] 'تأثير الاسم' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:34,328 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%AA%D8%B3%D8%AC%D9%8A%D9%84+%D8%A7%D9%84%D9%85%D9%82%D9%8A%D9%85%D9%8A%D9%86&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,574 [INFO] [GNews] 'تسجيل المقيمين' 관련 기사 9건 추가 수집 완료
2026-05-11 17:32:34,638 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D9%85%D8%B3%D9%8A%D8%B1%D8%A7%D8%AA+%D8%B1%D9%88%D8%B3%D9%8A%D8%A7&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,644 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%AF%D9%8A%D8%B1%D8%A8%D9%8A+%D8%A7%D9%84%D8%B1%D9%8A%D8%A7%D8%B6&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,659 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%A7%D9%84%D8%B7%D9%82%D8%B3+%D8%A7%D9%84%D8%B3%D8%B9%D9%88%D8%AF%D9%8A%D8%A9&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,689 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%AF%D9%87%D9%88%D9%86+%D8%A7%D9%84%D8%A8%D8%B7%D9%86&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,746 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%B1%D9%8A%D8%A7%D9%84+%D9%85%D8%AF%D8%B1%D9%8A%D8%AF&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:34,766 [INFO] [GNews] 'الدولار مقابل الجنيه' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:34,781 [INFO] [GNews] 'الحالة الصحية' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:34,828 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=%D8%A3%D8%B3%D8%B9%D8%A7%D8%B1+%D8%A7%D9%84%D8%B0%D9%87%D8%A8&lang=ar&country=sa&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:35,433 [INFO] [GNews] 'أسعار الذهب' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:35,450 [INFO] [GNews] 'ديربي الرياض' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:35,470 [INFO] [GNews] 'مسيرات روسيا' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:35,582 [INFO] [GNews] 'ريال مدريد' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:35,666 [INFO] [GNews] 'الطقس السعودية' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:35,696 [INFO] [GNews] 'دهون البطن' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:35,696 [INFO] [5단계] [ar] GNews 보강 완료 — +409건 (소요: 2초)
2026-05-11 17:32:35,696 [INFO] [6단계] [ar] 2차 클러스터링 + DB 저장 시작 (DBSCAN)
2026-05-11 17:32:35,696 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:35,697 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  3.72it/s]
2026-05-11 17:32:36,244 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:36,248 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:36,257 [INFO] [sub-cluster-metric] 전체 23건 | SUB 3개 | 노이즈 17건(73.9%) | Silhouette 0.561
2026-05-11 17:32:37,736 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:37,737 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00, 10.25it/s]
2026-05-11 17:32:37,954 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:37,959 [INFO]     -> [필터링] 50개 중 2개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:37,966 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:37,996 [INFO]     -> [영속화 성공] 보강 기사 2건 DB 등록 완료
2026-05-11 17:32:38,003 [INFO] [sub-cluster-metric] 전체 21건 | SUB 1개 | 노이즈 15건(71.4%) | Silhouette nan
2026-05-11 17:32:39,272 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:39,272 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  8.85it/s]
2026-05-11 17:32:39,512 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:39,514 [INFO]     -> [필터링] 50개 중 2개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:39,518 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:39,528 [INFO]     -> [영속화 성공] 보강 기사 2건 DB 등록 완료
2026-05-11 17:32:39,531 [INFO] [sub-cluster-metric] 전체 21건 | SUB 1개 | 노이즈 1건(4.8%) | Silhouette nan
2026-05-11 17:32:40,702 [INFO] [preprocess] 9 → 중복제거 9 → 단문제거 9
2026-05-11 17:32:40,703 [INFO] [embedder] 임베딩 생성: 9건
Batches: 100%|██████████| 1/1 [00:00<00:00, 26.77it/s]
2026-05-11 17:32:40,753 [INFO] [embedder] 완료 — shape: (9, 384)
2026-05-11 17:32:40,754 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:40,756 [INFO] [sub-cluster-metric] 전체 18건 | SUB 1개 | 노이즈 16건(88.9%) | Silhouette nan
2026-05-11 17:32:41,937 [INFO] [sub-cluster-metric] 전체 15건 | SUB 1개 | 노이즈 13건(86.7%) | Silhouette nan
2026-05-11 17:32:43,051 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:43,052 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  5.44it/s]
2026-05-11 17:32:43,447 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:43,451 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:43,458 [INFO] [sub-cluster-metric] 전체 14건 | SUB 1개 | 노이즈 10건(71.4%) | Silhouette nan
2026-05-11 17:32:44,731 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:44,733 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00, 12.68it/s]
2026-05-11 17:32:44,913 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:44,914 [INFO]     -> [필터링] 50개 중 34개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:44,917 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:44,936 [INFO]     -> [영속화 성공] 보강 기사 34건 DB 등록 완료
2026-05-11 17:32:44,938 [INFO] [sub-cluster-metric] 전체 47건 | SUB 1개 | 노이즈 1건(2.1%) | Silhouette nan
2026-05-11 17:32:46,238 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:46,239 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  7.47it/s]
2026-05-11 17:32:46,529 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:46,533 [INFO]     -> [필터링] 50개 중 27개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:46,540 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:46,563 [INFO]     -> [영속화 성공] 보강 기사 27건 DB 등록 완료
2026-05-11 17:32:46,568 [INFO] [sub-cluster-metric] 전체 40건 | SUB 1개 | 노이즈 3건(7.5%) | Silhouette nan
2026-05-11 17:32:48,185 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:48,186 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  6.70it/s]
2026-05-11 17:32:48,500 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:48,502 [INFO]     -> [필터링] 50개 중 31개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:48,507 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:48,522 [INFO]     -> [영속화 성공] 보강 기사 31건 DB 등록 완료
2026-05-11 17:32:48,526 [INFO] [sub-cluster-metric] 전체 43건 | SUB 2개 | 노이즈 4건(9.3%) | Silhouette 0.573
2026-05-11 17:32:49,739 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:49,740 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00, 13.13it/s]
2026-05-11 17:32:49,908 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:49,910 [INFO]     -> [필터링] 50개 중 46개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:49,912 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:49,925 [INFO]     -> [영속화 성공] 보강 기사 46건 DB 등록 완료
2026-05-11 17:32:49,927 [INFO] [sub-cluster-metric] 전체 57건 | SUB 1개 | 노이즈 1건(1.8%) | Silhouette nan
2026-05-11 17:32:51,775 [INFO] [6단계] [ar] 2차 클러스터링 + DB 저장 완료 — ROOT 10개 / SUB 13개 / 기사 299건 (소요: 16초)
2026-05-11 17:32:51,776 [INFO] [pipeline] [ar] 전체 처리 완료 (소요: 20초)
2026-05-11 17:32:51,781 [INFO] [4단계] [en] ROOT 이슈 이름 생성 중 (Gemini) — 8개
2026-05-11 17:32:53,845 [INFO] [4단계] [en] ROOT 이슈 이름 생성 완료 (소요: 2초)
2026-05-11 17:32:53,845 [INFO] [5단계] [en] GNews 보강 수집 시작 (병렬)
2026-05-11 17:32:53,845 [INFO] [GNews] 'US immigration doctors' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,869 [INFO] [GNews] 'newborn vitamin deficiency' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,883 [INFO] [GNews] 'David Attenborough species' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,894 [INFO] [GNews] 'California governor race' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,906 [INFO] [GNews] 'Mother s Day flowers price' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,918 [INFO] [GNews] 'US strikes Iran' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,929 [INFO] [GNews] 'Kanye West UK travel' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:53,940 [INFO] [GNews] 'Meghan Markle Netflix' 키워드로 추가 보강 수집 시작 (lang: en, country: us)
2026-05-11 17:32:54,927 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=newborn+vitamin+deficiency&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:54,932 [INFO] [GNews] 'newborn vitamin deficiency' 관련 기사 0건 추가 수집 완료
2026-05-11 17:32:55,030 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=US+immigration+doctors&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:55,059 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=Kanye+West+UK+travel&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:55,142 [INFO] [GNews] 'Kanye West UK travel' 관련 기사 3건 추가 수집 완료
2026-05-11 17:32:55,174 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=US+strikes+Iran&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:55,241 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=Meghan+Markle+Netflix&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:55,254 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=Mother+s+Day+flowers+price&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:55,259 [INFO] [GNews] 'Mother s Day flowers price' 관련 기사 2건 추가 수집 완료
2026-05-11 17:32:55,455 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=California+governor+race&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:55,751 [INFO] [GNews] 'US immigration doctors' 관련 기사 24건 추가 수집 완료
2026-05-11 17:32:55,851 [INFO] HTTP Request: GET https://gnews.io/api/v4/search?q=David+Attenborough+species&lang=en&country=us&max=50&apikey=ee6745404cceb58750da6f5a13115801 "HTTP/1.1 200 OK"
2026-05-11 17:32:56,000 [INFO] [GNews] 'US strikes Iran' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:56,067 [INFO] [GNews] 'David Attenborough species' 관련 기사 5건 추가 수집 완료
2026-05-11 17:32:56,078 [INFO] [GNews] 'Meghan Markle Netflix' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:56,270 [INFO] [GNews] 'California governor race' 관련 기사 50건 추가 수집 완료
2026-05-11 17:32:56,272 [INFO] [5단계] [en] GNews 보강 완료 — +184건 (소요: 2초)
2026-05-11 17:32:56,272 [INFO] [6단계] [en] 2차 클러스터링 + DB 저장 시작 (DBSCAN)
2026-05-11 17:32:56,272 [INFO] [preprocess] 24 → 중복제거 24 → 단문제거 24
2026-05-11 17:32:56,272 [INFO] [embedder] 임베딩 생성: 24건
Batches: 100%|██████████| 1/1 [00:00<00:00,  2.22it/s]
2026-05-11 17:32:56,732 [INFO] [embedder] 완료 — shape: (24, 384)
2026-05-11 17:32:56,733 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:56,735 [INFO] [sub-cluster-metric] 전체 11건 | SUB 0개 | 노이즈 11건(100.0%) | Silhouette nan
2026-05-11 17:32:56,742 [INFO] [sub-cluster-metric] 전체 10건 | SUB 0개 | 노이즈 10건(100.0%) | Silhouette nan
2026-05-11 17:32:56,746 [INFO] [preprocess] 5 → 중복제거 5 → 단문제거 5
2026-05-11 17:32:56,746 [INFO] [embedder] 임베딩 생성: 5건
Batches: 100%|██████████| 1/1 [00:00<00:00, 26.97it/s]
2026-05-11 17:32:56,787 [INFO] [embedder] 완료 — shape: (5, 384)
2026-05-11 17:32:56,789 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:56,790 [INFO] [sub-cluster-metric] 전체 6건 | SUB 0개 | 노이즈 6건(100.0%) | Silhouette nan
2026-05-11 17:32:56,796 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:56,797 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00, 11.73it/s]
2026-05-11 17:32:56,980 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:56,982 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:56,984 [INFO] [sub-cluster-metric] 전체 5건 | SUB 1개 | 노이즈 3건(60.0%) | Silhouette nan
2026-05-11 17:32:58,211 [INFO] [preprocess] 2 → 중복제거 2 → 단문제거 2
2026-05-11 17:32:58,211 [INFO] [embedder] 임베딩 생성: 2건
2026-05-11 17:32:58,228 [INFO] [embedder] 완료 — shape: (2, 384)
2026-05-11 17:32:58,229 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:32:58,230 [INFO] [sub-cluster-metric] 전체 4건 | SUB 1개 | 노이즈 2건(50.0%) | Silhouette nan
Batches: 100%|██████████| 1/1 [00:00<00:00, 70.22it/s]
2026-05-11 17:32:59,134 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:32:59,134 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00,  4.85it/s]
2026-05-11 17:32:59,561 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:32:59,563 [INFO]     -> [필터링] 50개 중 8개 기사 통과 (유사도 >= 0.7)
2026-05-11 17:32:59,565 [WARNING] [save_extra] 'GNews' source가 DB에 없습니다. 기본값 1을 시도합니다.
2026-05-11 17:32:59,572 [INFO]     -> [영속화 성공] 보강 기사 8건 DB 등록 완료
2026-05-11 17:32:59,574 [INFO] [sub-cluster-metric] 전체 11건 | SUB 1개 | 노이즈 2건(18.2%) | Silhouette nan
2026-05-11 17:33:00,586 [INFO] [preprocess] 3 → 중복제거 3 → 단문제거 3
2026-05-11 17:33:00,586 [INFO] [embedder] 임베딩 생성: 3건
Batches: 100%|██████████| 1/1 [00:00<00:00, 37.39it/s]
2026-05-11 17:33:00,617 [INFO] [embedder] 완료 — shape: (3, 384)
2026-05-11 17:33:00,618 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:33:00,620 [INFO] [sub-cluster-metric] 전체 3건 | SUB 0개 | 노이즈 3건(100.0%) | Silhouette nan
2026-05-11 17:33:00,635 [INFO] [preprocess] 50 → 중복제거 50 → 단문제거 50
2026-05-11 17:33:00,636 [INFO] [embedder] 임베딩 생성: 50건
Batches: 100%|██████████| 2/2 [00:00<00:00, 12.37it/s]
2026-05-11 17:33:00,812 [INFO] [embedder] 완료 — shape: (50, 384)
2026-05-11 17:33:00,813 [WARNING]     -> [경고] 보강 수집된 기사가 ROOT 이슈와 연관성이 낮아 모두 제외되었습니다.
2026-05-11 17:33:00,815 [INFO] [sub-cluster-metric] 전체 3건 | SUB 0개 | 노이즈 3건(100.0%) | Silhouette nan
2026-05-11 17:33:00,969 [INFO] [6단계] [en] 2차 클러스터링 + DB 저장 완료 — ROOT 8개 / SUB 3개 / 기사 53건 (소요: 4초)
2026-05-11 17:33:00,969 [INFO] [pipeline] [en] 전체 처리 완료 (소요: 9초)
2026-05-11 17:33:00,970 [INFO] [pipeline] 전체 파이프라인 완료 (총 소요: 1분 41초)
2026-05-11 17:33:00,981 [INFO] [pipeline] 클러스터링 완료 (1분 41초)
2026-05-11 17:33:01,039 [INFO] [pipeline-summary] started pipeline_run_id=13 candidates=38
2026-05-11 17:33:06,292 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:06,293 [INFO] [summary][pipeline-summary:13:e10321be-0c5e-4796-87ac-c8126420cd8e] llm_http_done purpose=summary status=200 elapsed_ms=5032.0 model=gpt-5-mini reasoning_effort=minimal total_tokens=6404 reasoning_tokens=0
2026-05-11 17:33:06,307 [INFO] [summary][pipeline-summary:13:e10321be-0c5e-4796-87ac-c8126420cd8e] summarize_done issue_id=e10321be-0c5e-4796-87ac-c8126420cd8e issue_type=ROOT total_ms=5047.7 summary_length=195 background_length=289 warnings=background_format_normalized
2026-05-11 17:33:06,422 [INFO] [pipeline-summary] generated issue_id=e10321be-0c5e-4796-87ac-c8126420cd8e articles=8 warnings=background_format_normalized
2026-05-11 17:33:11,309 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:11,311 [INFO] [summary][pipeline-summary:13:818c9e6a-754f-400b-8eff-e2754883fe09] llm_http_done purpose=summary status=200 elapsed_ms=4747.3 model=gpt-5-mini reasoning_effort=minimal total_tokens=7068 reasoning_tokens=0
2026-05-11 17:33:11,314 [INFO] [summary][pipeline-summary:13:818c9e6a-754f-400b-8eff-e2754883fe09] summarize_done issue_id=818c9e6a-754f-400b-8eff-e2754883fe09 issue_type=ROOT total_ms=4751.5 summary_length=166 background_length=350 warnings=background_format_normalized
2026-05-11 17:33:11,460 [INFO] [pipeline-summary] generated issue_id=818c9e6a-754f-400b-8eff-e2754883fe09 articles=8 warnings=background_format_normalized
2026-05-11 17:33:16,942 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:16,945 [INFO] [summary][pipeline-summary:13:1611fe09-6a4d-4738-abff-0b29f651c121] llm_http_done purpose=summary status=200 elapsed_ms=5339.7 model=gpt-5-mini reasoning_effort=minimal total_tokens=9368 reasoning_tokens=0
2026-05-11 17:33:16,947 [INFO] [summary][pipeline-summary:13:1611fe09-6a4d-4738-abff-0b29f651c121] summarize_done issue_id=1611fe09-6a4d-4738-abff-0b29f651c121 issue_type=ROOT total_ms=5342.7 summary_length=172 background_length=434 warnings=background_format_normalized
2026-05-11 17:33:17,032 [INFO] [pipeline-summary] generated issue_id=1611fe09-6a4d-4738-abff-0b29f651c121 articles=8 warnings=background_format_normalized
2026-05-11 17:33:29,472 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:29,473 [INFO] [summary][pipeline-summary:13:cd38d704-aac9-488a-b1d6-855d6150e1e3] llm_http_done purpose=summary status=200 elapsed_ms=12305.9 model=gpt-5-mini reasoning_effort=minimal total_tokens=6050 reasoning_tokens=0
2026-05-11 17:33:34,352 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:34,353 [INFO] [summary][pipeline-summary:13:cd38d704-aac9-488a-b1d6-855d6150e1e3] llm_http_done purpose=repair status=200 elapsed_ms=4877.1 model=gpt-5-nano reasoning_effort=minimal total_tokens=1316 reasoning_tokens=0
2026-05-11 17:33:34,355 [INFO] [summary][pipeline-summary:13:cd38d704-aac9-488a-b1d6-855d6150e1e3] summarize_done issue_id=cd38d704-aac9-488a-b1d6-855d6150e1e3 issue_type=ROOT total_ms=17188.1 summary_length=123 background_length=282 warnings=background_format_normalized,repair_attempted,unsupported_numeric_claim,repair_succeeded,background_format_normalized
2026-05-11 17:33:34,432 [INFO] [pipeline-summary] generated issue_id=cd38d704-aac9-488a-b1d6-855d6150e1e3 articles=8 warnings=background_format_normalized,repair_attempted,unsupported_numeric_claim,repair_succeeded
2026-05-11 17:33:38,855 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:38,859 [INFO] [summary][pipeline-summary:13:5f56e9e1-4d34-4723-98af-e8215e6f277c] llm_http_done purpose=summary status=200 elapsed_ms=4273.5 model=gpt-5-mini reasoning_effort=minimal total_tokens=4462 reasoning_tokens=0
2026-05-11 17:33:41,208 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:41,209 [INFO] [summary][pipeline-summary:13:5f56e9e1-4d34-4723-98af-e8215e6f277c] llm_http_done purpose=repair status=200 elapsed_ms=2346.3 model=gpt-5-nano reasoning_effort=minimal total_tokens=1136 reasoning_tokens=0
2026-05-11 17:33:41,289 [INFO] [pipeline-summary] generated issue_id=5f56e9e1-4d34-4723-98af-e8215e6f277c articles=8 warnings=background_format_normalized,repair_attempted,background_format_invalid,unsupported_numeric_claim,repair_succeeded,extractive_fallback
2026-05-11 17:33:50,733 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:50,735 [INFO] [summary][pipeline-summary:13:4e8de79f-0d09-4821-8bf7-f4853c79ef0c] llm_http_done purpose=summary status=200 elapsed_ms=9321.1 model=gpt-5-mini reasoning_effort=minimal total_tokens=5785 reasoning_tokens=0
2026-05-11 17:33:50,736 [INFO] [summary][pipeline-summary:13:4e8de79f-0d09-4821-8bf7-f4853c79ef0c] summarize_done issue_id=4e8de79f-0d09-4821-8bf7-f4853c79ef0c issue_type=ROOT total_ms=9322.8 summary_length=206 background_length=363 warnings=background_format_normalized
2026-05-11 17:33:50,812 [INFO] [pipeline-summary] generated issue_id=4e8de79f-0d09-4821-8bf7-f4853c79ef0c articles=8 warnings=background_format_normalized
2026-05-11 17:33:55,953 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:33:55,954 [INFO] [summary][pipeline-summary:13:d80c69ae-ad71-424e-9d0e-e38b7b9f43ca] llm_http_done purpose=summary status=200 elapsed_ms=4983.1 model=gpt-5-mini reasoning_effort=minimal total_tokens=6483 reasoning_tokens=0
2026-05-11 17:33:55,955 [INFO] [summary][pipeline-summary:13:d80c69ae-ad71-424e-9d0e-e38b7b9f43ca] summarize_done issue_id=d80c69ae-ad71-424e-9d0e-e38b7b9f43ca issue_type=ROOT total_ms=4984.9 summary_length=146 background_length=309 warnings=background_format_normalized
2026-05-11 17:33:56,112 [INFO] [pipeline-summary] generated issue_id=d80c69ae-ad71-424e-9d0e-e38b7b9f43ca articles=8 warnings=background_format_normalized
2026-05-11 17:34:01,280 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:01,283 [INFO] [summary][pipeline-summary:13:a4995652-a37f-4150-9630-da27c9d9fa85] llm_http_done purpose=summary status=200 elapsed_ms=4925.7 model=gpt-5-mini reasoning_effort=minimal total_tokens=7908 reasoning_tokens=0
2026-05-11 17:34:01,286 [INFO] [summary][pipeline-summary:13:a4995652-a37f-4150-9630-da27c9d9fa85] summarize_done issue_id=a4995652-a37f-4150-9630-da27c9d9fa85 issue_type=ROOT total_ms=4929.6 summary_length=118 background_length=316 warnings=background_format_normalized
2026-05-11 17:34:01,425 [INFO] [pipeline-summary] generated issue_id=a4995652-a37f-4150-9630-da27c9d9fa85 articles=6 warnings=background_format_normalized
2026-05-11 17:34:07,433 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:07,434 [INFO] [summary][pipeline-summary:13:d1d1727c-6ef8-4d9d-bfcc-4579cc54b6d3] llm_http_done purpose=summary status=200 elapsed_ms=5796.4 model=gpt-5-mini reasoning_effort=minimal total_tokens=6980 reasoning_tokens=0
2026-05-11 17:34:07,436 [INFO] [summary][pipeline-summary:13:d1d1727c-6ef8-4d9d-bfcc-4579cc54b6d3] summarize_done issue_id=d1d1727c-6ef8-4d9d-bfcc-4579cc54b6d3 issue_type=ROOT total_ms=5798.5 summary_length=121 background_length=417 warnings=background_format_normalized
2026-05-11 17:34:07,596 [INFO] [pipeline-summary] generated issue_id=d1d1727c-6ef8-4d9d-bfcc-4579cc54b6d3 articles=8 warnings=background_format_normalized
2026-05-11 17:34:13,628 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:13,629 [INFO] [summary][pipeline-summary:13:f74b8045-aac2-40f5-adeb-ec06cb473a2b] llm_http_done purpose=summary status=200 elapsed_ms=5760.7 model=gpt-5-mini reasoning_effort=minimal total_tokens=5765 reasoning_tokens=0
2026-05-11 17:34:16,948 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:16,953 [INFO] [summary][pipeline-summary:13:f74b8045-aac2-40f5-adeb-ec06cb473a2b] llm_http_done purpose=repair status=200 elapsed_ms=3321.1 model=gpt-5-nano reasoning_effort=minimal total_tokens=1302 reasoning_tokens=0
2026-05-11 17:34:17,085 [INFO] [pipeline-summary] generated issue_id=f74b8045-aac2-40f5-adeb-ec06cb473a2b articles=8 warnings=repair_attempted,unsupported_numeric_claim,repair_succeeded,background_format_normalized,extractive_fallback
2026-05-11 17:34:23,084 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:23,092 [INFO] [summary][pipeline-summary:13:45822301-1d49-4260-8e7e-a3d1d7e2a13d] llm_http_done purpose=summary status=200 elapsed_ms=5714.0 model=gpt-5-mini reasoning_effort=minimal total_tokens=8231 reasoning_tokens=0
2026-05-11 17:34:23,096 [INFO] [summary][pipeline-summary:13:45822301-1d49-4260-8e7e-a3d1d7e2a13d] summarize_done issue_id=45822301-1d49-4260-8e7e-a3d1d7e2a13d issue_type=ROOT total_ms=5718.4 summary_length=184 background_length=399 warnings=background_format_normalized
2026-05-11 17:34:23,221 [INFO] [pipeline-summary] generated issue_id=45822301-1d49-4260-8e7e-a3d1d7e2a13d articles=8 warnings=background_format_normalized
2026-05-11 17:34:29,125 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:29,127 [INFO] [summary][pipeline-summary:13:9a326c7c-fcf9-4432-a7f1-e5d74b63177a] llm_http_done purpose=summary status=200 elapsed_ms=5664.1 model=gpt-5-mini reasoning_effort=minimal total_tokens=6438 reasoning_tokens=0
2026-05-11 17:34:29,130 [INFO] [summary][pipeline-summary:13:9a326c7c-fcf9-4432-a7f1-e5d74b63177a] summarize_done issue_id=9a326c7c-fcf9-4432-a7f1-e5d74b63177a issue_type=ROOT total_ms=5670.8 summary_length=130 background_length=355 warnings=background_format_normalized
2026-05-11 17:34:29,245 [INFO] [pipeline-summary] generated issue_id=9a326c7c-fcf9-4432-a7f1-e5d74b63177a articles=8 warnings=background_format_normalized
2026-05-11 17:34:34,657 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:34,662 [INFO] [summary][pipeline-summary:13:6d02f431-cac7-4d38-834c-2850d1fda098] llm_http_done purpose=summary status=200 elapsed_ms=5247.5 model=gpt-5-mini reasoning_effort=minimal total_tokens=8486 reasoning_tokens=0
2026-05-11 17:34:34,663 [INFO] [summary][pipeline-summary:13:6d02f431-cac7-4d38-834c-2850d1fda098] summarize_done issue_id=6d02f431-cac7-4d38-834c-2850d1fda098 issue_type=ROOT total_ms=5253.5 summary_length=141 background_length=372 warnings=background_format_normalized
2026-05-11 17:34:34,779 [INFO] [pipeline-summary] generated issue_id=6d02f431-cac7-4d38-834c-2850d1fda098 articles=8 warnings=background_format_normalized
2026-05-11 17:34:40,802 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:40,802 [INFO] [summary][pipeline-summary:13:939f69d8-548b-4a13-a539-f2bfc0e46261] llm_http_done purpose=summary status=200 elapsed_ms=5854.3 model=gpt-5-mini reasoning_effort=minimal total_tokens=6148 reasoning_tokens=0
2026-05-11 17:34:40,812 [INFO] [summary][pipeline-summary:13:939f69d8-548b-4a13-a539-f2bfc0e46261] summarize_done issue_id=939f69d8-548b-4a13-a539-f2bfc0e46261 issue_type=ROOT total_ms=5858.8 summary_length=151 background_length=341 warnings=background_format_normalized
2026-05-11 17:34:40,919 [INFO] [pipeline-summary] generated issue_id=939f69d8-548b-4a13-a539-f2bfc0e46261 articles=6 warnings=background_format_normalized
2026-05-11 17:34:48,487 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:48,514 [INFO] [summary][pipeline-summary:13:42f3f0c3-72ec-46dd-ad1d-4c2a8bda1f35] llm_http_done purpose=summary status=200 elapsed_ms=7414.5 model=gpt-5-mini reasoning_effort=minimal total_tokens=8678 reasoning_tokens=0
2026-05-11 17:34:48,518 [INFO] [summary][pipeline-summary:13:42f3f0c3-72ec-46dd-ad1d-4c2a8bda1f35] summarize_done issue_id=42f3f0c3-72ec-46dd-ad1d-4c2a8bda1f35 issue_type=ROOT total_ms=7419.1 summary_length=216 background_length=376 warnings=background_format_normalized
2026-05-11 17:34:48,663 [INFO] [pipeline-summary] generated issue_id=42f3f0c3-72ec-46dd-ad1d-4c2a8bda1f35 articles=8 warnings=background_format_normalized
2026-05-11 17:34:56,516 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:34:56,518 [INFO] [summary][pipeline-summary:13:915c98a0-b51b-47c2-8d2f-949a4102bbf6] llm_http_done purpose=summary status=200 elapsed_ms=7622.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=8680 reasoning_tokens=0
2026-05-11 17:34:56,521 [INFO] [summary][pipeline-summary:13:915c98a0-b51b-47c2-8d2f-949a4102bbf6] summarize_done issue_id=915c98a0-b51b-47c2-8d2f-949a4102bbf6 issue_type=ROOT total_ms=7627.7 summary_length=221 background_length=360 warnings=background_format_normalized
2026-05-11 17:34:56,650 [INFO] [pipeline-summary] generated issue_id=915c98a0-b51b-47c2-8d2f-949a4102bbf6 articles=8 warnings=background_format_normalized
2026-05-11 17:35:03,438 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:03,439 [INFO] [summary][pipeline-summary:13:f98fb9be-f096-4cd6-902f-47d70b61adcc] llm_http_done purpose=summary status=200 elapsed_ms=6566.1 model=gpt-5-mini reasoning_effort=minimal total_tokens=9139 reasoning_tokens=0
2026-05-11 17:35:03,442 [INFO] [summary][pipeline-summary:13:f98fb9be-f096-4cd6-902f-47d70b61adcc] summarize_done issue_id=f98fb9be-f096-4cd6-902f-47d70b61adcc issue_type=ROOT total_ms=6571.0 summary_length=130 background_length=380 warnings=forbidden_system_phrase_removed,background_format_normalized
2026-05-11 17:35:03,624 [INFO] [pipeline-summary] generated issue_id=f98fb9be-f096-4cd6-902f-47d70b61adcc articles=7 warnings=forbidden_system_phrase_removed,background_format_normalized
2026-05-11 17:35:08,560 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:08,561 [INFO] [summary][pipeline-summary:13:7471334d-b282-4a82-bd1c-d69596a2f2a5] llm_http_done purpose=summary status=200 elapsed_ms=4735.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=2511 reasoning_tokens=0
2026-05-11 17:35:08,562 [INFO] [summary][pipeline-summary:13:7471334d-b282-4a82-bd1c-d69596a2f2a5] summarize_done issue_id=7471334d-b282-4a82-bd1c-d69596a2f2a5 issue_type=ROOT total_ms=4736.9 summary_length=153 background_length=364 warnings=background_format_normalized
2026-05-11 17:35:08,652 [INFO] [pipeline-summary] generated issue_id=7471334d-b282-4a82-bd1c-d69596a2f2a5 articles=1 warnings=background_format_normalized
2026-05-11 17:35:13,884 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:13,886 [INFO] [summary][pipeline-summary:13:2fbc859a-4346-4df2-a14b-319ecf5f144d] llm_http_done purpose=summary status=200 elapsed_ms=5110.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=2996 reasoning_tokens=0
2026-05-11 17:35:13,892 [INFO] [summary][pipeline-summary:13:2fbc859a-4346-4df2-a14b-319ecf5f144d] summarize_done issue_id=2fbc859a-4346-4df2-a14b-319ecf5f144d issue_type=ROOT total_ms=5114.8 summary_length=147 background_length=361 warnings=background_format_normalized
2026-05-11 17:35:14,023 [INFO] [pipeline-summary] generated issue_id=2fbc859a-4346-4df2-a14b-319ecf5f144d articles=1 warnings=background_format_normalized
2026-05-11 17:35:18,033 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:18,038 [INFO] [summary][pipeline-summary:13:6489d61c-0d6b-4ea3-8e02-c5fe0f7049e9] llm_http_done purpose=summary status=200 elapsed_ms=3721.2 model=gpt-5-mini reasoning_effort=minimal total_tokens=5326 reasoning_tokens=0
2026-05-11 17:35:18,039 [INFO] [summary][pipeline-summary:13:6489d61c-0d6b-4ea3-8e02-c5fe0f7049e9] summarize_done issue_id=6489d61c-0d6b-4ea3-8e02-c5fe0f7049e9 issue_type=ROOT total_ms=3727.6 summary_length=130 background_length=307 warnings=background_format_normalized,forbidden_system_phrase_removed
2026-05-11 17:35:18,188 [INFO] [pipeline-summary] generated issue_id=6489d61c-0d6b-4ea3-8e02-c5fe0f7049e9 articles=5 warnings=background_format_normalized,forbidden_system_phrase_removed
2026-05-11 17:35:22,908 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:22,911 [INFO] [summary][pipeline-summary:13:66fd3fe2-b8fd-4fdf-a478-e1c8ebffae49] llm_http_done purpose=summary status=200 elapsed_ms=4450.7 model=gpt-5-mini reasoning_effort=minimal total_tokens=2068 reasoning_tokens=0
2026-05-11 17:35:25,453 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:25,455 [INFO] [summary][pipeline-summary:13:66fd3fe2-b8fd-4fdf-a478-e1c8ebffae49] llm_http_done purpose=repair status=200 elapsed_ms=2540.5 model=gpt-5-nano reasoning_effort=minimal total_tokens=1086 reasoning_tokens=0
2026-05-11 17:35:25,455 [INFO] [summary][pipeline-summary:13:66fd3fe2-b8fd-4fdf-a478-e1c8ebffae49] summarize_done issue_id=66fd3fe2-b8fd-4fdf-a478-e1c8ebffae49 issue_type=ROOT total_ms=6996.1 summary_length=85 background_length=239 warnings=forbidden_system_phrase_removed,background_format_normalized,forbidden_system_phrase_removed,repair_attempted,summary_sentence_count_invalid,repair_succeeded,background_format_normalized
2026-05-11 17:35:25,587 [INFO] [pipeline-summary] generated issue_id=66fd3fe2-b8fd-4fdf-a478-e1c8ebffae49 articles=1 warnings=forbidden_system_phrase_removed,background_format_normalized,repair_attempted,summary_sentence_count_invalid,repair_succeeded
2026-05-11 17:35:29,758 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:29,759 [INFO] [summary][pipeline-summary:13:daa38c83-1c99-4775-9b11-fbef95f8ec06] llm_http_done purpose=summary status=200 elapsed_ms=3959.5 model=gpt-5-mini reasoning_effort=minimal total_tokens=2306 reasoning_tokens=0
2026-05-11 17:35:29,761 [INFO] [summary][pipeline-summary:13:daa38c83-1c99-4775-9b11-fbef95f8ec06] summarize_done issue_id=daa38c83-1c99-4775-9b11-fbef95f8ec06 issue_type=ROOT total_ms=3961.3 summary_length=139 background_length=286 warnings=background_format_normalized
2026-05-11 17:35:29,867 [INFO] [pipeline-summary] generated issue_id=daa38c83-1c99-4775-9b11-fbef95f8ec06 articles=1 warnings=background_format_normalized
2026-05-11 17:35:35,077 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:35,081 [INFO] [summary][pipeline-summary:13:5edba1fb-a04d-4127-acbb-7e84b776f789] llm_http_done purpose=summary status=200 elapsed_ms=4688.3 model=gpt-5-mini reasoning_effort=minimal total_tokens=3247 reasoning_tokens=0
2026-05-11 17:35:35,083 [INFO] [summary][pipeline-summary:13:5edba1fb-a04d-4127-acbb-7e84b776f789] summarize_done issue_id=5edba1fb-a04d-4127-acbb-7e84b776f789 issue_type=ROOT total_ms=4693.1 summary_length=132 background_length=340 warnings=background_format_normalized
2026-05-11 17:35:35,455 [INFO] [pipeline-summary] generated issue_id=5edba1fb-a04d-4127-acbb-7e84b776f789 articles=4 warnings=background_format_normalized
2026-05-11 17:35:40,711 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:40,712 [INFO] [summary][pipeline-summary:13:9fd6a937-15d1-4359-a119-558523ce6c8e] llm_http_done purpose=summary status=200 elapsed_ms=4344.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=2806 reasoning_tokens=0
2026-05-11 17:35:40,713 [INFO] [summary][pipeline-summary:13:9fd6a937-15d1-4359-a119-558523ce6c8e] summarize_done issue_id=9fd6a937-15d1-4359-a119-558523ce6c8e issue_type=ROOT total_ms=4345.6 summary_length=120 background_length=305 warnings=background_format_normalized
2026-05-11 17:35:40,847 [INFO] [pipeline-summary] generated issue_id=9fd6a937-15d1-4359-a119-558523ce6c8e articles=3 warnings=background_format_normalized
2026-05-11 17:35:47,806 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:47,808 [INFO] [summary][pipeline-summary:13:f3a6cf12-b751-483b-a012-e3057dc95f88] llm_http_done purpose=summary status=200 elapsed_ms=6642.9 model=gpt-5-mini reasoning_effort=minimal total_tokens=4101 reasoning_tokens=0
2026-05-11 17:35:47,814 [INFO] [summary][pipeline-summary:13:f3a6cf12-b751-483b-a012-e3057dc95f88] summarize_done issue_id=f3a6cf12-b751-483b-a012-e3057dc95f88 issue_type=ROOT total_ms=6653.0 summary_length=169 background_length=374 warnings=background_format_normalized
2026-05-11 17:35:48,000 [INFO] [pipeline-summary] generated issue_id=f3a6cf12-b751-483b-a012-e3057dc95f88 articles=8 warnings=background_format_normalized
2026-05-11 17:35:53,833 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:53,834 [INFO] [summary][pipeline-summary:13:e5570594-961d-408a-b3a1-5acc6f0bc164] llm_http_done purpose=summary status=200 elapsed_ms=5506.9 model=gpt-5-mini reasoning_effort=minimal total_tokens=5084 reasoning_tokens=0
2026-05-11 17:35:57,299 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:35:57,300 [INFO] [summary][pipeline-summary:13:e5570594-961d-408a-b3a1-5acc6f0bc164] llm_http_done purpose=repair status=200 elapsed_ms=3462.2 model=gpt-5-nano reasoning_effort=minimal total_tokens=1106 reasoning_tokens=0
2026-05-11 17:35:57,508 [INFO] [pipeline-summary] generated issue_id=e5570594-961d-408a-b3a1-5acc6f0bc164 articles=8 warnings=background_format_normalized,repair_attempted,unsupported_numeric_claim,repair_succeeded,background_format_invalid,extractive_fallback
2026-05-11 17:36:02,426 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:02,429 [INFO] [summary][pipeline-summary:13:ab604efc-86af-417b-bf7c-1d0964fb3547] llm_http_done purpose=summary status=200 elapsed_ms=4542.8 model=gpt-5-mini reasoning_effort=minimal total_tokens=2293 reasoning_tokens=0
2026-05-11 17:36:04,523 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:04,525 [INFO] [summary][pipeline-summary:13:ab604efc-86af-417b-bf7c-1d0964fb3547] llm_http_done purpose=repair status=200 elapsed_ms=2094.4 model=gpt-5-nano reasoning_effort=minimal total_tokens=1082 reasoning_tokens=0
2026-05-11 17:36:04,731 [INFO] [pipeline-summary] generated issue_id=ab604efc-86af-417b-bf7c-1d0964fb3547 articles=1 warnings=forbidden_system_phrase_removed,background_format_normalized,repair_attempted,summary_sentence_count_invalid,repair_succeeded,extractive_fallback
2026-05-11 17:36:09,996 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:09,997 [INFO] [summary][pipeline-summary:13:dea57694-3dfd-4dec-a1fb-b659a3771d76] llm_http_done purpose=summary status=200 elapsed_ms=5019.2 model=gpt-5-mini reasoning_effort=minimal total_tokens=5131 reasoning_tokens=0
2026-05-11 17:36:14,244 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:14,246 [INFO] [summary][pipeline-summary:13:dea57694-3dfd-4dec-a1fb-b659a3771d76] llm_http_done purpose=repair status=200 elapsed_ms=4248.2 model=gpt-5-nano reasoning_effort=minimal total_tokens=1364 reasoning_tokens=0
2026-05-11 17:36:14,350 [INFO] [pipeline-summary] generated issue_id=dea57694-3dfd-4dec-a1fb-b659a3771d76 articles=8 warnings=background_format_normalized,repair_attempted,unsupported_numeric_claim,repair_succeeded,background_format_invalid,extractive_fallback
2026-05-11 17:36:19,316 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:19,317 [INFO] [summary][pipeline-summary:13:9cd5a170-b09f-4537-9682-918082bdfe9b] llm_http_done purpose=summary status=200 elapsed_ms=4782.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=4297 reasoning_tokens=0
2026-05-11 17:36:19,318 [INFO] [summary][pipeline-summary:13:9cd5a170-b09f-4537-9682-918082bdfe9b] summarize_done issue_id=9cd5a170-b09f-4537-9682-918082bdfe9b issue_type=ROOT total_ms=4785.7 summary_length=134 background_length=388 warnings=background_format_normalized
2026-05-11 17:36:19,410 [INFO] [pipeline-summary] generated issue_id=9cd5a170-b09f-4537-9682-918082bdfe9b articles=8 warnings=background_format_normalized
2026-05-11 17:36:25,415 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:25,416 [INFO] [summary][pipeline-summary:13:9b34dcdd-8257-4ed7-aab1-a0b93f561048] llm_http_done purpose=summary status=200 elapsed_ms=5820.7 model=gpt-5-mini reasoning_effort=minimal total_tokens=5410 reasoning_tokens=0
2026-05-11 17:36:25,417 [INFO] [summary][pipeline-summary:13:9b34dcdd-8257-4ed7-aab1-a0b93f561048] summarize_done issue_id=9b34dcdd-8257-4ed7-aab1-a0b93f561048 issue_type=ROOT total_ms=5823.5 summary_length=172 background_length=340 warnings=background_format_normalized
2026-05-11 17:36:25,542 [INFO] [pipeline-summary] generated issue_id=9b34dcdd-8257-4ed7-aab1-a0b93f561048 articles=8 warnings=background_format_normalized
2026-05-11 17:36:30,372 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:30,373 [INFO] [summary][pipeline-summary:13:904c95d2-d0a3-4c1e-9c05-d199073fb528] llm_http_done purpose=summary status=200 elapsed_ms=4659.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=2906 reasoning_tokens=0
2026-05-11 17:36:30,373 [INFO] [summary][pipeline-summary:13:904c95d2-d0a3-4c1e-9c05-d199073fb528] summarize_done issue_id=904c95d2-d0a3-4c1e-9c05-d199073fb528 issue_type=ROOT total_ms=4663.5 summary_length=124 background_length=339 warnings=background_format_normalized
2026-05-11 17:36:30,453 [INFO] [pipeline-summary] generated issue_id=904c95d2-d0a3-4c1e-9c05-d199073fb528 articles=8 warnings=background_format_normalized
2026-05-11 17:36:35,188 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:35,190 [INFO] [summary][pipeline-summary:13:8c3e05dc-c99e-4a43-9628-1e90b2b3c016] llm_http_done purpose=summary status=200 elapsed_ms=4606.0 model=gpt-5-mini reasoning_effort=minimal total_tokens=2525 reasoning_tokens=0
2026-05-11 17:36:35,191 [INFO] [summary][pipeline-summary:13:8c3e05dc-c99e-4a43-9628-1e90b2b3c016] summarize_done issue_id=8c3e05dc-c99e-4a43-9628-1e90b2b3c016 issue_type=ROOT total_ms=4607.8 summary_length=101 background_length=330 warnings=background_format_normalized
2026-05-11 17:36:35,262 [INFO] [pipeline-summary] generated issue_id=8c3e05dc-c99e-4a43-9628-1e90b2b3c016 articles=2 warnings=background_format_normalized
2026-05-11 17:36:40,446 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:40,449 [INFO] [summary][pipeline-summary:13:d698f5f0-d791-4d33-b35d-8d678b971cfb] llm_http_done purpose=summary status=200 elapsed_ms=4996.6 model=gpt-5-mini reasoning_effort=minimal total_tokens=2978 reasoning_tokens=0
2026-05-11 17:36:40,451 [INFO] [summary][pipeline-summary:13:d698f5f0-d791-4d33-b35d-8d678b971cfb] summarize_done issue_id=d698f5f0-d791-4d33-b35d-8d678b971cfb issue_type=ROOT total_ms=5004.2 summary_length=151 background_length=364 warnings=background_format_normalized
2026-05-11 17:36:40,602 [INFO] [pipeline-summary] generated issue_id=d698f5f0-d791-4d33-b35d-8d678b971cfb articles=8 warnings=background_format_normalized
2026-05-11 17:36:46,083 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:46,086 [INFO] [summary][pipeline-summary:13:b7b8cd0a-5a42-4486-8c51-a427d4fb3a7d] llm_http_done purpose=summary status=200 elapsed_ms=5189.9 model=gpt-5-mini reasoning_effort=minimal total_tokens=2737 reasoning_tokens=0
2026-05-11 17:36:46,091 [INFO] [summary][pipeline-summary:13:b7b8cd0a-5a42-4486-8c51-a427d4fb3a7d] summarize_done issue_id=b7b8cd0a-5a42-4486-8c51-a427d4fb3a7d issue_type=ROOT total_ms=5203.7 summary_length=107 background_length=354 warnings=background_format_normalized
2026-05-11 17:36:46,251 [INFO] [pipeline-summary] generated issue_id=b7b8cd0a-5a42-4486-8c51-a427d4fb3a7d articles=6 warnings=background_format_normalized
2026-05-11 17:36:51,269 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:51,272 [INFO] [summary][pipeline-summary:13:647ee3dd-24cb-43f4-aedb-fa6c231a3841] llm_http_done purpose=summary status=200 elapsed_ms=4818.2 model=gpt-5-mini reasoning_effort=minimal total_tokens=2327 reasoning_tokens=0
2026-05-11 17:36:51,274 [INFO] [summary][pipeline-summary:13:647ee3dd-24cb-43f4-aedb-fa6c231a3841] summarize_done issue_id=647ee3dd-24cb-43f4-aedb-fa6c231a3841 issue_type=ROOT total_ms=4823.9 summary_length=165 background_length=355 warnings=background_format_normalized
2026-05-11 17:36:51,450 [INFO] [pipeline-summary] generated issue_id=647ee3dd-24cb-43f4-aedb-fa6c231a3841 articles=3 warnings=background_format_normalized
2026-05-11 17:36:55,566 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:36:55,590 [INFO] [summary][pipeline-summary:13:7ebd2c14-c11f-4fa8-b9d4-d75182171965] llm_http_done purpose=summary status=200 elapsed_ms=3905.1 model=gpt-5-mini reasoning_effort=minimal total_tokens=2091 reasoning_tokens=0
2026-05-11 17:36:55,592 [INFO] [summary][pipeline-summary:13:7ebd2c14-c11f-4fa8-b9d4-d75182171965] summarize_done issue_id=7ebd2c14-c11f-4fa8-b9d4-d75182171965 issue_type=ROOT total_ms=3908.3 summary_length=83 background_length=274 warnings=background_format_normalized
2026-05-11 17:36:55,718 [INFO] [pipeline-summary] generated issue_id=7ebd2c14-c11f-4fa8-b9d4-d75182171965 articles=2 warnings=background_format_normalized
2026-05-11 17:37:00,789 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:37:00,791 [INFO] [summary][pipeline-summary:13:b5c784c5-e81b-4e6e-87b3-9debbd46e2c9] llm_http_done purpose=summary status=200 elapsed_ms=4843.4 model=gpt-5-mini reasoning_effort=minimal total_tokens=2314 reasoning_tokens=0
2026-05-11 17:37:00,793 [INFO] [summary][pipeline-summary:13:b5c784c5-e81b-4e6e-87b3-9debbd46e2c9] summarize_done issue_id=b5c784c5-e81b-4e6e-87b3-9debbd46e2c9 issue_type=ROOT total_ms=4846.4 summary_length=147 background_length=309 warnings=background_format_normalized
2026-05-11 17:37:00,902 [INFO] [pipeline-summary] generated issue_id=b5c784c5-e81b-4e6e-87b3-9debbd46e2c9 articles=3 warnings=background_format_normalized
2026-05-11 17:37:05,501 [INFO] HTTP Request: POST https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions "HTTP/1.1 200 OK"
2026-05-11 17:37:05,503 [INFO] [summary][pipeline-summary:13:48b16902-07ae-4a2d-9b68-259f19961a2d] llm_http_done purpose=summary status=200 elapsed_ms=4436.4 model=gpt-5-mini reasoning_effort=minimal total_tokens=2631 reasoning_tokens=0
2026-05-11 17:37:05,505 [INFO] [summary][pipeline-summary:13:48b16902-07ae-4a2d-9b68-259f19961a2d] summarize_done issue_id=48b16902-07ae-4a2d-9b68-259f19961a2d issue_type=ROOT total_ms=4438.7 summary_length=117 background_length=358 warnings=background_format_normalized
2026-05-11 17:37:05,591 [INFO] [pipeline-summary] generated issue_id=48b16902-07ae-4a2d-9b68-259f19961a2d articles=3 warnings=background_format_normalized
2026-05-11 17:37:05,591 [INFO] [pipeline-summary] completed pipeline_run_id=13 total=38 generated=38 skipped=0 failed=0
2026-05-11 17:37:05,591 [INFO] [pipeline] 요약 생성 완료 (4분 4초) — total=38 generated=38 skipped=0 failed=0
2026-05-11 17:37:05,685 [INFO] [pipeline] 전체 완료 — pipeline_run_id=13 (총 15분 18초)

Process finished with exit code 0
