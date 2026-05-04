/* =========================================================
   Development seed: Korea news snapshot at 2026-04-30 14:00 KST

   This seed is intentionally kept outside Flyway migrations. It inserts a
   curated, source-linked Korea-only sample for the globe MVP.
   ========================================================= */

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM countries WHERE iso3 = 'KOR') THEN
        RAISE EXCEPTION 'Required country KOR is missing. Run country seed migration first.';
    END IF;
END $$;

INSERT INTO pipeline_runs (run_at, status, total_articles)
VALUES ('2026-04-30 14:00:00+09'::timestamptz, 'COMPLETED', 20)
ON CONFLICT (run_at) DO UPDATE
SET
    status = EXCLUDED.status,
    total_articles = EXCLUDED.total_articles;

INSERT INTO news_sources (name, domain, home_country_id, language_code, ingest_type, is_active)
VALUES
    ('Associated Press', 'apnews.com', NULL, 'en', 'MANUAL', TRUE),
    ('WSAU', 'wsau.com', NULL, 'en', 'MANUAL', TRUE),
    ('ING Think', 'think.ing.com', NULL, 'en', 'MANUAL', TRUE),
    ('Korea JoongAng Daily', 'koreajoongangdaily.joins.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('AJU Press', 'ajupress.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('Tom''s Hardware', 'tomshardware.com', NULL, 'en', 'MANUAL', TRUE),
    ('PC Gamer', 'pcgamer.com', NULL, 'en', 'MANUAL', TRUE),
    ('Yonhap News Agency', 'en.yna.co.kr', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('Seoul Economic Daily', 'en.sedaily.com', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE),
    ('Le Monde', 'lemonde.fr', NULL, 'en', 'MANUAL', TRUE),
    ('Korea.net', 'korea.net', (SELECT id FROM countries WHERE iso3 = 'KOR'), 'en', 'MANUAL', TRUE)
ON CONFLICT (domain) DO UPDATE
SET
    name = EXCLUDED.name,
    home_country_id = EXCLUDED.home_country_id,
    language_code = EXCLUDED.language_code,
    ingest_type = EXCLUDED.ingest_type,
    is_active = EXCLUDED.is_active;

CREATE TEMP TABLE seed_root_issues (
    id UUID PRIMARY KEY,
    title_ko VARCHAR(300) NOT NULL,
    summary_ko TEXT,
    background_ko TEXT,
    status VARCHAR(20) NOT NULL,
    first_detected_at TIMESTAMPTZ,
    last_detected_at TIMESTAMPTZ,
    representative_country_id BIGINT,
    hot_score NUMERIC(10, 4) NOT NULL,
    article_count INT NOT NULL,
    pipeline_run_id BIGINT
) ON COMMIT DROP;

INSERT INTO seed_root_issues (
    id,
    title_ko,
    summary_ko,
    background_ko,
    status,
    first_detected_at,
    last_detected_at,
    representative_country_id,
    hot_score,
    article_count,
    pipeline_run_id
)
VALUES
    ('20260430-1400-4001-8000-000000000001', '반도체 수출 호조와 성장 전망',
     '4월 말 한국 경제의 가장 강한 신호는 AI 메모리 수요가 이끄는 수출 회복이다. 반도체 호조가 성장률 전망을 떠받치지만 에너지 가격과 물가 부담이 동반 리스크로 남아 있다.',
     '한국은 수출 의존도가 높고 반도체 비중이 커서 글로벌 AI 투자 사이클에 민감하다. 같은 호황이 원자재 수입 비용과 통화정책 부담을 동시에 키울 수 있다.',
     'ACTIVE', '2026-04-23 09:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 98.7000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000002', 'KOSPI 사상 최고치와 과열 논쟁',
     'KOSPI가 6,600선을 넘어 사상 최고권에 진입하며 한국 증시가 글로벌 시가총액 순위에서 주목받고 있다. 반도체 중심 상승이 강하지만 단기 급등에 따른 조정 가능성도 커졌다.',
     '증시 랠리는 기업 실적 기대, 외국인 매수, AI 관련주 선호가 겹친 결과다. 시장 규모가 빠르게 커질수록 실물경제와 주가 사이의 괴리도 UX상 설명해야 할 핵심 포인트가 된다.',
     'ACTIVE', '2026-04-27 09:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 96.3000, 3, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000003', '삼성전자 노조 보상 갈등',
     '삼성전자 반도체 사업장의 대규모 노조 집회가 AI 칩 호황의 과실 배분 문제를 전면에 올렸다. 보상 갈등은 생산 차질 가능성과 글로벌 메모리 공급 안정성 이슈로 이어지고 있다.',
     '메모리 업황 개선은 기업 이익을 키우지만 노동 보상 기준을 둘러싼 내부 갈등도 키운다. 한국 반도체 생태계의 경쟁력은 설비 투자뿐 아니라 숙련 인력 유지에 달려 있다.',
     'ACTIVE', '2026-04-23 15:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 94.8000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000004', 'HBM 경쟁과 메모리 업체 수익성',
     'SK하이닉스와 삼성전자가 AI 메모리 수요를 타고 실적 기대를 끌어올리고 있다. HBM 주도권, EUV 투자, 성과급 격차가 산업 경쟁과 인력 이동의 핵심 변수로 부상했다.',
     'AI 서버 투자가 늘면서 HBM과 고성능 DRAM은 전략 자산이 됐다. 한국 기업의 수익성은 기술 로드맵, 장비 확보, 고객사 락인에 의해 크게 좌우된다.',
     'ACTIVE', '2026-04-20 09:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 93.9000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000005', '윤석열 전 대통령 재판과 정치 리스크',
     '윤석열 전 대통령 관련 재판과 수사 이슈가 한국 정치의 잔여 불확실성으로 남아 있다. 드론 비행, 계엄 관련 혐의, 제도적 후속 조치가 국내 정치 신뢰도에 영향을 준다.',
     '정치 리스크는 금융시장과 대외 신뢰도에도 영향을 줄 수 있다. 사법 절차의 속도와 공정성 논쟁은 향후 국정 운영 안정성을 판단하는 배경 정보다.',
     'ACTIVE', '2026-04-24 15:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 92.6000, 3, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000006', '북한 미사일 시험과 안보 긴장',
     '북한의 단거리 미사일과 무기체계 시험은 한반도 안보 긴장을 다시 끌어올렸다. 남북 대화 기대가 약해지는 가운데 방위, 외교, 시장 심리에 복합 영향을 준다.',
     '북한 도발은 한국의 방위 태세와 미국·일본 공조를 동시에 자극한다. 특히 클러스터 탄두, 신형 함정, 전술 미사일 관련 보도는 군사적 위험 평가의 핵심 근거다.',
     'ACTIVE', '2026-04-08 09:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 91.1000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000007', '대미 투자와 관세 대응 프레임',
     '한국은 미국 투자 약속과 관세 리스크 사이에서 정책적 균형을 맞추고 있다. 대미 투자 법제화와 외국인 자금 흐름은 수출 기업 전략에 직접 연결된다.',
     '미국 시장 접근성은 자동차, 배터리, 반도체에 중요하다. 대규모 투자 약속은 관세 완화 카드가 될 수 있지만 국내 투자 여력과 산업 정책 논쟁을 함께 만든다.',
     'ACTIVE', '2026-03-12 15:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 89.4000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000008', '중동 전쟁과 에너지 수입 리스크',
     '중동 전쟁과 고유가는 한국의 에너지 안보, 물가, 산업 원가를 동시에 압박한다. 정부 재정 대응과 외교 노선은 생활비와 기업 비용에 직접 영향을 준다.',
     '한국은 원유와 LNG 수입 의존도가 높아 중동 충격이 빠르게 국내 가격으로 전이된다. 에너지 리스크는 단기 물가뿐 아니라 반도체·화학·운송 비용에도 영향을 준다.',
     'ACTIVE', '2026-04-02 10:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 88.2000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000009', '물가 재가속과 통화정책 제약',
     '유가와 수입물가 상승으로 한국의 물가 압력이 다시 커지고 있다. 한국은행은 성장 둔화 우려와 인플레이션 관리 사이에서 금리 결정의 제약을 받고 있다.',
     '물가가 목표를 웃돌면 금리 인하 여력이 줄어든다. 동시에 소비 회복이 약하면 긴축 장기화가 내수와 취약계층 부담을 키울 수 있다.',
     'ACTIVE', '2026-04-02 13:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 86.9000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-4001-8000-000000000010', '외국인 자금 유입과 AI 주식 쏠림',
     '외국인 투자자가 삼성전자와 SK하이닉스 등 반도체 대형주를 집중 매수하면서 한국 시장의 상승 동력이 강화됐다. 동시에 AI 테마 쏠림과 실적 기대의 지속 가능성은 점검 대상이다.',
     '자금 유입은 환율과 주가를 안정시킬 수 있지만 특정 업종 집중은 조정 시 충격을 키운다. AI 반도체 실적이 기대를 유지하는지가 핵심이다.',
     'ACTIVE', '2026-04-16 09:00:00+09', '2026-04-30 14:00:00+09', (SELECT id FROM countries WHERE iso3 = 'KOR'), 85.5000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz));

INSERT INTO issues (
    id,
    parent_id,
    issue_type,
    title_ko,
    first_detected_at,
    last_detected_at,
    representative_country_id,
    hot_score,
    article_count,
    pipeline_run_id
)
SELECT
    id,
    NULL,
    'ROOT',
    title_ko,
    first_detected_at,
    last_detected_at,
    representative_country_id,
    hot_score,
    article_count,
    pipeline_run_id
FROM seed_root_issues
ON CONFLICT (id) DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    issue_type = EXCLUDED.issue_type,
    title_ko = EXCLUDED.title_ko,
    first_detected_at = EXCLUDED.first_detected_at,
    last_detected_at = EXCLUDED.last_detected_at,
    representative_country_id = EXCLUDED.representative_country_id,
    hot_score = EXCLUDED.hot_score,
    article_count = EXCLUDED.article_count,
    pipeline_run_id = EXCLUDED.pipeline_run_id,
    updated_at = NOW();

INSERT INTO issue_summaries (
    issue_id,
    summary_ko,
    background_ko,
    status
)
SELECT
    id,
    summary_ko,
    background_ko,
    'READY'
FROM seed_root_issues
WHERE summary_ko IS NOT NULL
   OR background_ko IS NOT NULL
ON CONFLICT (issue_id) DO UPDATE
SET
    summary_ko = EXCLUDED.summary_ko,
    background_ko = EXCLUDED.background_ko,
    status = EXCLUDED.status,
    updated_at = NOW();

CREATE TEMP TABLE seed_sub_issues (
    id UUID PRIMARY KEY,
    issue_id UUID NOT NULL,
    title_ko VARCHAR(300) NOT NULL,
    summary_ko TEXT,
    background_ko TEXT,
    first_detected_at TIMESTAMPTZ,
    last_detected_at TIMESTAMPTZ,
    hot_score NUMERIC(10, 4) NOT NULL,
    article_count INT NOT NULL,
    pipeline_run_id BIGINT
) ON COMMIT DROP;

INSERT INTO seed_sub_issues (
    id,
    issue_id,
    title_ko,
    summary_ko,
    background_ko,
    first_detected_at,
    last_detected_at,
    hot_score,
    article_count,
    pipeline_run_id
)
VALUES
    ('20260430-1400-5001-8000-000000000001', '20260430-1400-4001-8000-000000000001', '4월 수출 반등의 중심은 반도체',
     '로이터 조사 기반 보도는 4월 수출이 반도체 호황에 힘입어 다시 강하게 늘 것으로 봤다. 수출 회복은 성장 전망을 끌어올리지만 특정 품목 의존도를 높인다.',
     'AI 서버 투자와 메모리 가격 상승은 한국 수출의 단기 버팀목이다.', '2026-04-29 09:00:00+09', '2026-04-30 14:00:00+09', 99.1000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000002', '20260430-1400-4001-8000-000000000001', '강한 성장 뒤의 에너지·물가 부담',
     'GDP와 수출 지표는 개선됐지만 고유가와 수입 비용은 하반기 성장 경로의 리스크로 남았다. 성장 호조가 체감 경기로 확산되는지가 관건이다.',
     '반도체 중심 성장은 넓은 내수 회복과 함께 봐야 지속성을 판단할 수 있다.', '2026-04-23 09:00:00+09', '2026-04-30 14:00:00+09', 95.9000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000003', '20260430-1400-4001-8000-000000000002', 'KOSPI 6,690선 접근',
     'KOSPI가 6,690.90으로 또다시 사상 최고치를 기록했다. 반도체 기대와 외국인 매수가 지수 상승을 이끌었다.',
     '지수 급등은 투자심리 개선 신호지만 단기 과열 부담도 함께 키운다.', '2026-04-29 09:00:00+09', '2026-04-30 14:00:00+09', 97.3000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000004', '20260430-1400-4001-8000-000000000002', '시장 규모 세계 8위권 진입',
     '한국 증시 시가총액이 빠르게 늘며 글로벌 시장 순위에서도 존재감이 커졌다. 시장 전체 가치 상승은 기업 실적 기대와 투자자 재평가가 맞물린 결과다.',
     '시가총액 확대는 자본시장 경쟁력의 신호지만 실물경제와의 괴리를 점검해야 한다.', '2026-04-28 09:00:00+09', '2026-04-30 14:00:00+09', 94.8000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000005', '20260430-1400-4001-8000-000000000003', '평택 반도체 단지 대규모 집회',
     '삼성전자 노동자들이 평택 반도체 단지에서 보상 확대를 요구하며 집회를 열었다. 노조는 AI 칩 호황의 이익 배분을 핵심 요구로 내세웠다.',
     '반도체 생산시설의 노동 갈등은 국내 문제를 넘어 글로벌 메모리 공급망 리스크가 될 수 있다.', '2026-04-23 15:00:00+09', '2026-04-30 14:00:00+09', 96.6000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000006', '20260430-1400-4001-8000-000000000003', '생산 차질 가능성과 파업 압박',
     '집회 이후 일부 야간 생산 차질 가능성이 보도되며 노사 협상 압박이 커졌다. 보상 체계 논쟁은 생산성과 인력 유지 문제로 번지고 있다.',
     '삼성전자는 글로벌 메모리 공급의 핵심 축이라 단기 차질도 시장 심리에 영향을 줄 수 있다.', '2026-04-24 22:00:00+09', '2026-04-30 14:00:00+09', 93.2000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000007', '20260430-1400-4001-8000-000000000004', 'SK하이닉스와 삼성의 실적 기대',
     '두 대형 메모리 기업 모두 AI 수요를 바탕으로 실적 기대를 키우고 있다. HBM 공급 능력과 고객사 확보가 수익성 격차를 만든다.',
     'HBM 시장은 가격과 물량 모두에서 고부가가치 영역으로 평가된다.', '2026-04-24 17:00:00+09', '2026-04-30 14:00:00+09', 95.7000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000008', '20260430-1400-4001-8000-000000000004', '성과급 격차와 인력 이동 압력',
     'SK하이닉스의 높은 성과급 전망은 삼성전자 노동자들의 보상 요구와 맞물려 업계 인력 경쟁을 자극한다. 보상 격차는 기술 인력 유출 위험으로 연결된다.',
     '첨단 메모리 경쟁은 장비보다 인력과 공정 경험의 축적이 중요하다.', '2026-04-20 23:00:00+09', '2026-04-30 14:00:00+09', 92.5000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000009', '20260430-1400-4001-8000-000000000005', '평양 드론 비행 혐의 재판',
     '검찰은 윤석열 전 대통령의 평양 드론 비행 관련 혐의에 중형을 구형했다. 안보 이슈와 국내 정치 리스크가 결합된 사건으로 해석된다.',
     '전직 대통령 재판은 국내 정치 안정성과 군 통수권 신뢰 문제를 동시에 건드린다.', '2026-04-24 15:00:00+09', '2026-04-30 14:00:00+09', 93.8000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000010', '20260430-1400-4001-8000-000000000005', '계엄 관련 재판의 정치적 후폭풍',
     '계엄 관련 혐의와 별도 재판들은 한국 정치권의 제도 개편 논쟁을 계속 자극한다. 사법 절차의 장기화는 시장과 외교 일정에도 간접 영향을 준다.',
     '정치 리스크는 정책 예측 가능성과 투자자 신뢰를 흔들 수 있다.', '2026-01-13 21:00:00+09', '2026-04-30 14:00:00+09', 89.7000, 2, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000011', '20260430-1400-4001-8000-000000000006', '북한 단거리 미사일 시험',
     '북한은 남북관계 개선 기대를 조롱한 뒤 해상 방향으로 미사일을 발사했다. 이는 한국의 안보 경계와 외교 메시지를 동시에 압박한다.',
     '미사일 시험은 한미일 안보 협력과 금융시장 위험 프리미엄을 흔드는 반복 변수다.', '2026-04-08 09:00:00+09', '2026-04-30 14:00:00+09', 92.9000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000012', '20260430-1400-4001-8000-000000000006', '클러스터 탄두와 신형 무기체계',
     '북한의 무기체계 시험 보도는 전술 무기 성능 고도화 가능성을 보여준다. 한국은 미사일 방어와 대북 억제 전략을 재점검해야 한다.',
     '전술 미사일 고도화는 군사 충돌 억제 비용을 높인다.', '2026-04-09 13:30:00+09', '2026-04-30 14:00:00+09', 90.2000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000013', '20260430-1400-4001-8000-000000000007', '3500억 달러 대미 투자 이행법',
     '한국 국회는 미국 투자 약속을 관리하기 위한 법안을 통과시켰다. 관세 리스크 완화와 대미 협상력 확보가 핵심 배경이다.',
     '대미 투자는 수출기업의 시장 접근성을 지키는 동시에 국내 산업 투자 배분 논쟁을 만든다.', '2026-03-12 15:00:00+09', '2026-04-30 14:00:00+09', 91.3000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000014', '20260430-1400-4001-8000-000000000007', '외국인 자금의 반도체 집중 매수',
     '외국인 투자자들은 4월 삼성전자와 SK하이닉스를 중심으로 매수세를 키웠다. 이는 대미 투자·관세 환경 속에서도 한국 반도체에 대한 기대가 강하다는 신호다.',
     '자본 유입은 지수 상승을 돕지만 특정 업종 쏠림은 리스크를 키운다.', '2026-04-16 09:00:00+09', '2026-04-30 14:00:00+09', 88.1000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000015', '20260430-1400-4001-8000-000000000008', '고유가가 물가와 성장에 미치는 압박',
     '한국은행은 중동 전쟁과 고유가가 4월 이후 물가 상승 압력을 키울 수 있다고 봤다. 에너지 비용은 소비자 물가와 기업 원가에 동시에 반영된다.',
     '한국은 에너지 수입 의존도가 높아 유가 충격이 빠르게 체감물가로 번진다.', '2026-04-02 13:00:00+09', '2026-04-30 14:00:00+09', 89.6000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000016', '20260430-1400-4001-8000-000000000008', '한국 외교의 제3의 길 논쟁',
     '프랑스의 대아시아 메시지는 한국이 미중 경쟁과 에너지 불확실성 속에서 어느 정도의 전략적 자율성을 가질 수 있는지 묻는다. 안보와 경제 의존성의 균형이 핵심이다.',
     '한국은 미국 안보 우산, 중국 시장, 중동 에너지라는 세 축을 동시에 고려해야 한다.', '2026-04-04 09:00:00+09', '2026-04-30 14:00:00+09', 84.9000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000017', '20260430-1400-4001-8000-000000000009', '4월 이후 물가 상승 경계',
     '고유가와 환율 부담은 4월 이후 한국 물가를 다시 자극할 수 있다. 이는 금리 인하 기대를 제한하고 생활비 부담을 키운다.',
     '중앙은행은 성장과 물가 사이의 균형을 잡아야 한다.', '2026-04-02 13:00:00+09', '2026-04-30 14:00:00+09', 88.8000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000018', '20260430-1400-4001-8000-000000000009', '한국은행 금리 동결과 데이터 의존성',
     '한국은행은 4월 금리를 동결하며 성장 둔화와 물가 압력 사이에서 신중한 태도를 보였다. 향후 결정은 유가, 환율, 소비 회복 지표에 달려 있다.',
     '금리 경로는 가계부채와 부동산, 환율 안정성까지 함께 고려해야 한다.', '2026-04-10 16:00:00+09', '2026-04-30 14:00:00+09', 85.2000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000019', '20260430-1400-4001-8000-000000000010', '외국인 매수와 반도체 대형주 쏠림',
     '외국인 자금은 4월 한국 반도체 대형주에 집중됐다. 이는 AI 메모리 수익성에 대한 신뢰를 보여주지만 포트폴리오 집중도도 높인다.',
     '외국인 수급은 단기 시장 방향을 좌우할 만큼 영향력이 크다.', '2026-04-16 09:00:00+09', '2026-04-30 14:00:00+09', 87.7000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz)),
    ('20260430-1400-5001-8000-000000000020', '20260430-1400-4001-8000-000000000010', 'AI 칩 호황과 시장 재평가',
     'AI 칩 수요는 삼성전자와 SK하이닉스의 이익 전망뿐 아니라 한국 시장 전체의 밸류에이션 재평가를 이끌고 있다. 다만 랠리 지속에는 실적 확인이 필요하다.',
     '테마 장세가 실적 장세로 이어지는지가 다음 관찰 포인트다.', '2026-04-23 17:00:00+09', '2026-04-30 14:00:00+09', 83.6000, 1, (SELECT id FROM pipeline_runs WHERE run_at = '2026-04-30 14:00:00+09'::timestamptz));

INSERT INTO issues (
    id,
    parent_id,
    issue_type,
    title_ko,
    first_detected_at,
    last_detected_at,
    representative_country_id,
    hot_score,
    article_count,
    pipeline_run_id
)
SELECT
    seed_sub_issues.id,
    seed_sub_issues.issue_id,
    'SUB',
    seed_sub_issues.title_ko,
    seed_sub_issues.first_detected_at,
    seed_sub_issues.last_detected_at,
    parent_issues.representative_country_id,
    seed_sub_issues.hot_score,
    seed_sub_issues.article_count,
    seed_sub_issues.pipeline_run_id
FROM seed_sub_issues
JOIN issues parent_issues ON parent_issues.id = seed_sub_issues.issue_id
ON CONFLICT (id) DO UPDATE
SET
    parent_id = EXCLUDED.parent_id,
    issue_type = EXCLUDED.issue_type,
    title_ko = EXCLUDED.title_ko,
    first_detected_at = EXCLUDED.first_detected_at,
    last_detected_at = EXCLUDED.last_detected_at,
    representative_country_id = EXCLUDED.representative_country_id,
    hot_score = EXCLUDED.hot_score,
    article_count = EXCLUDED.article_count,
    pipeline_run_id = EXCLUDED.pipeline_run_id,
    updated_at = NOW();

INSERT INTO issue_summaries (
    issue_id,
    summary_ko,
    background_ko,
    status
)
SELECT
    id,
    summary_ko,
    background_ko,
    'READY'
FROM seed_sub_issues
WHERE summary_ko IS NOT NULL
   OR background_ko IS NOT NULL
ON CONFLICT (issue_id) DO UPDATE
SET
    summary_ko = EXCLUDED.summary_ko,
    background_ko = EXCLUDED.background_ko,
    status = EXCLUDED.status,
    updated_at = NOW();

CREATE TEMP TABLE seed_articles (
    id UUID PRIMARY KEY,
    source_id BIGINT NOT NULL,
    external_id VARCHAR(255),
    url TEXT NOT NULL,
    category VARCHAR(100),
    original_language VARCHAR(10),
    original_title TEXT NOT NULL,
    translated_title_ko TEXT,
    thumbnail_url TEXT,
    published_at TIMESTAMPTZ,
    collected_at TIMESTAMPTZ NOT NULL,
    root_issue_id UUID,
    sub_issue_id UUID,
    cluster_score NUMERIC(10, 4) NOT NULL,
    processing_status VARCHAR(20) NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_articles (
    id,
    source_id,
    external_id,
    url,
    category,
    original_language,
    original_title,
    translated_title_ko,
    thumbnail_url,
    published_at,
    collected_at,
    root_issue_id,
    sub_issue_id,
    cluster_score,
    processing_status
)
VALUES
    ('20260430-1400-6001-8000-000000000001', (SELECT id FROM news_sources WHERE domain = 'wsau.com'), 'seed-202604301400-001',
     'https://wsau.com/2026/04/29/south-korea-exports-seen-rising-sharply-again-in-april-on-chip-boom-reuters-poll/',
     'economy', 'en', 'South Korea exports seen rising sharply again in April on chip boom: Reuters poll',
     '반도체 호황에 4월 한국 수출 급증 전망', NULL, '2026-04-29 09:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000001', '20260430-1400-5001-8000-000000000001', 0.9800, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000002', (SELECT id FROM news_sources WHERE domain = 'think.ing.com'), 'seed-202604301400-002',
     'https://think.ing.com/snaps/korean-gdp-surged-with-an-expected-slowdown-2026-growth-outlook-is-now-higher/',
     'economy', 'en', 'South Korean GDP surges, but K-shaped growth is challenge for central bank',
     '한국 GDP 급등에도 K자형 성장과 물가 부담은 과제', NULL, '2026-04-23 09:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000001', '20260430-1400-5001-8000-000000000002', 0.9400, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000003', (SELECT id FROM news_sources WHERE domain = 'koreajoongangdaily.joins.com'), 'seed-202604301400-003',
     'https://koreajoongangdaily.joins.com/news/2026-04-29/business/finance/Kospi-hits-new-record-to-approach-6700-as-investors-bet-on-chip-demand/2581196',
     'finance', 'en', 'Kospi hits new record to approach 6,700 as investors bet on chip demand',
     '반도체 수요 기대에 KOSPI 6,700선 근접', NULL, '2026-04-29 09:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000002', '20260430-1400-5001-8000-000000000003', 0.9700, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000004', (SELECT id FROM news_sources WHERE domain = 'ajupress.com'), 'seed-202604301400-004',
     'https://www.ajupress.com/view/20260428182170049',
     'finance', 'en', 'South Korea’s KOSPI Hits Record Close as Market Cap Rises to World No. 8',
     'KOSPI 사상 최고 마감, 한국 시가총액 세계 8위권', NULL, '2026-04-28 18:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000002', '20260430-1400-5001-8000-000000000004', 0.9500, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000005', (SELECT id FROM news_sources WHERE domain = 'apnews.com'), 'seed-202604301400-005',
     'https://apnews.com/article/38e7a5030d3688850d3e8d8baf240f58',
     'industry', 'en', 'Samsung workers rally in South Korea, demanding higher pay and threatening to strike',
     '삼성전자 노동자, 임금 인상 요구하며 파업 경고', NULL, '2026-04-23 15:49:52+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000003', '20260430-1400-5001-8000-000000000005', 0.9700, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000006', (SELECT id FROM news_sources WHERE domain = 'tomshardware.com'), 'seed-202604301400-006',
     'https://www.tomshardware.com/tech-industry/big-tech/union-rally-causes-samsung-fab-production-to-plummet-by-58-percent-during-night-shift-as-workers-demand-up-to-usd400-000-bonuses-updated-figures-show-over-40-000-people-attended-rally-for-better-pay-and-bonuses',
     'industry', 'en', 'Union rally causes Samsung fab production to plummet by 58% during night shift',
     '삼성 노조 집회 이후 일부 야간 생산 차질 보도', NULL, '2026-04-24 22:10:34+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000003', '20260430-1400-5001-8000-000000000006', 0.9300, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000007', (SELECT id FROM news_sources WHERE domain = 'ajupress.com'), 'seed-202604301400-007',
     'https://www.ajupress.com/view/20260424170570104',
     'technology', 'en', 'Samsung Electronics, SK hynix Seen Posting Record 2026 Operating Profit on Memory Price Surge',
     '삼성전자·SK하이닉스, 메모리 가격 상승에 기록적 실적 전망', NULL, '2026-04-24 17:05:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000004', '20260430-1400-5001-8000-000000000007', 0.9600, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000008', (SELECT id FROM news_sources WHERE domain = 'tomshardware.com'), 'seed-202604301400-008',
     'https://www.tomshardware.com/tech-industry/sk-hynix-employees-could-receive-447000-bonuses-this-year',
     'technology', 'en', 'Every SK hynix employee could receive $477,000 bonuses this year',
     'SK하이닉스 직원 성과급 전망, 업계 보상 격차 부각', NULL, '2026-04-20 23:24:15+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000004', '20260430-1400-5001-8000-000000000008', 0.9300, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000009', (SELECT id FROM news_sources WHERE domain = 'apnews.com'), 'seed-202604301400-009',
     'https://apnews.com/article/ea057245a4295243128470c621555fdf',
     'politics', 'en', 'Prosecutors seek 30-year prison term for South Korea''s Yoon for drone flights over Pyongyang',
     '검찰, 평양 드론 비행 혐의 윤석열 전 대통령에 징역 30년 구형', NULL, '2026-04-24 15:48:36+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000005', '20260430-1400-5001-8000-000000000009', 0.9500, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000010', (SELECT id FROM news_sources WHERE domain = 'apnews.com'), 'seed-202604301400-010',
     'https://apnews.com/article/26b90a07c792ec2ba91619cec579aaca',
     'politics', 'en', 'South Korean prosecutor seeks death sentence for ex-leader Yoon over martial law decree',
     '계엄 관련 혐의로 윤석열 전 대통령 사형 구형 보도', NULL, '2026-01-13 21:46:20+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000005', '20260430-1400-5001-8000-000000000010', 0.8800, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000011', (SELECT id FROM news_sources WHERE domain = 'apnews.com'), 'seed-202604301400-011',
     'https://apnews.com/article/098ca1f60e71fe6aa25539d8a9e14c96',
     'security', 'en', 'North Korea fires missiles toward sea after ridiculing South''s hopes for better ties',
     '북한, 남북관계 개선 기대 조롱 뒤 해상 방향 미사일 발사', NULL, '2026-04-08 09:12:35+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000006', '20260430-1400-5001-8000-000000000011', 0.9500, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000012', (SELECT id FROM news_sources WHERE domain = 'en.yna.co.kr'), 'seed-202604301400-012',
     'https://en.yna.co.kr/view/AEN20260409005400315',
     'security', 'en', 'Yonhap News Summary',
     '연합뉴스 요약: 북한 무기 시험과 경제 대응 논의', NULL, '2026-04-09 13:30:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000006', '20260430-1400-5001-8000-000000000012', 0.9000, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000013', (SELECT id FROM news_sources WHERE domain = 'apnews.com'), 'seed-202604301400-013',
     'https://apnews.com/article/3bf0f709d9066d62b1b8f6e36e48638e',
     'trade', 'en', 'South Korean lawmakers pass law to manage Seoul''s pledge of $350 billion in US investments',
     '한국 국회, 3500억 달러 대미 투자 약속 관리 법안 통과', NULL, '2026-03-12 15:53:50+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000007', '20260430-1400-5001-8000-000000000013', 0.9200, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000014', (SELECT id FROM news_sources WHERE domain = 'en.sedaily.com'), 'seed-202604301400-014',
     'https://en.sedaily.com/finance/2026/04/16/foreign-investors-turn-buyers-scoop-up-samsung-and-sk-hynix',
     'finance', 'en', 'Foreign Investors Turn Buyers, Scoop Up Samsung and SK hynix in April',
     '외국인 투자자, 4월 삼성전자·SK하이닉스 집중 매수', NULL, '2026-04-16 09:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000007', '20260430-1400-5001-8000-000000000014', 0.9100, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000015', (SELECT id FROM news_sources WHERE domain = 'koreajoongangdaily.joins.com'), 'seed-202604301400-015',
     'https://koreajoongangdaily.joins.com/news/2026-04-02/business/economy/Inflation-likely-to-accelerate-after-April-from-high-oil-prices-BOK/2559650',
     'economy', 'en', 'Inflation likely to accelerate after April from high oil prices: BOK',
     '한국은행, 고유가로 4월 이후 물가 상승 가능성 경고', NULL, '2026-04-02 12:54:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000008', '20260430-1400-5001-8000-000000000015', 0.9000, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000016', (SELECT id FROM news_sources WHERE domain = 'lemonde.fr'), 'seed-202604301400-016',
     'https://www.lemonde.fr/en/international/article/2026/04/04/in-japan-and-south-korea-macron-advocates-for-a-third-way_6752113_4.html',
     'diplomacy', 'en', 'In Japan and South Korea, Macron advocates for a third way',
     '마크롱, 일본·한국에서 전략적 자율성 메시지', NULL, '2026-04-04 09:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000008', '20260430-1400-5001-8000-000000000016', 0.8500, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000017', (SELECT id FROM news_sources WHERE domain = 'ajupress.com'), 'seed-202604301400-017',
     'https://www.ajupress.com/view/20260422072138887',
     'economy', 'en', 'Korea''s March producer price surge by steepest in nearly four years',
     '3월 생산자물가, 에너지 충격에 약 4년 만의 최대 상승', NULL, '2026-04-22 07:21:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000009', '20260430-1400-5001-8000-000000000017', 0.8900, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000018', (SELECT id FROM news_sources WHERE domain = 'koreajoongangdaily.joins.com'), 'seed-202604301400-018',
     'https://koreajoongangdaily.joins.com/news/2026-04-10/business/finance/BOK-keeps-benchmark-interest-rate-unchanged-as-inflation-growth-pressures-persist-on-uncertain-Iran-war-developments/2566162',
     'finance', 'en', 'BOK keeps benchmark interest rate unchanged as inflation, growth pressures persist',
     '한국은행, 물가·성장 압력 속 기준금리 동결', NULL, '2026-04-10 16:37:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000009', '20260430-1400-5001-8000-000000000018', 0.8700, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000019', (SELECT id FROM news_sources WHERE domain = 'korea.net'), 'seed-202604301400-019',
     'https://www.korea.net/NewsFocus/Business/view?articleId=291497',
     'finance', 'en', 'Stock market breaks KRW 6,000T in value, 270% jump in 1 year',
     '한국 증시 시가총액 6000조 원 돌파', NULL, '2026-04-28 09:00:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000010', '20260430-1400-5001-8000-000000000019', 0.8700, 'CLUSTERED'),
    ('20260430-1400-6001-8000-000000000020', (SELECT id FROM news_sources WHERE domain = 'ajupress.com'), 'seed-202604301400-020',
     'https://www.ajupress.com/view/20260423172713863',
     'technology', 'en', 'Korea''s chip irony: record Samsung Elec shares and mass workers rally',
     '삼성전자 주가 기록과 대규모 노동자 집회가 동시에 부각', NULL, '2026-04-23 17:27:00+09', '2026-04-30 14:00:00+09',
     '20260430-1400-4001-8000-000000000010', '20260430-1400-5001-8000-000000000020', 0.8600, 'CLUSTERED');

INSERT INTO articles (
    id,
    source_id,
    external_id,
    url,
    category,
    original_language,
    original_title,
    translated_title_ko,
    thumbnail_url,
    published_at,
    collected_at,
    issue_id,
    cluster_score,
    processing_status
)
SELECT
    id,
    source_id,
    external_id,
    url,
    category,
    original_language,
    original_title,
    translated_title_ko,
    thumbnail_url,
    published_at,
    collected_at,
    sub_issue_id,
    cluster_score,
    processing_status
FROM seed_articles
ON CONFLICT (url) DO UPDATE
SET
    source_id = EXCLUDED.source_id,
    external_id = EXCLUDED.external_id,
    category = EXCLUDED.category,
    original_language = EXCLUDED.original_language,
    original_title = EXCLUDED.original_title,
    translated_title_ko = EXCLUDED.translated_title_ko,
    thumbnail_url = EXCLUDED.thumbnail_url,
    published_at = EXCLUDED.published_at,
    collected_at = EXCLUDED.collected_at,
    issue_id = EXCLUDED.issue_id,
    cluster_score = EXCLUDED.cluster_score,
    processing_status = EXCLUDED.processing_status,
    updated_at = NOW();

INSERT INTO article_countries (article_id, country_id, role, score)
SELECT articles.id, countries.id, 'PRIMARY', 1.0000
FROM articles
JOIN countries ON countries.iso3 = 'KOR'
WHERE articles.external_id LIKE 'seed-202604301400-%'
ON CONFLICT (article_id, country_id, role) DO UPDATE
SET score = EXCLUDED.score;

DELETE FROM issue_summary_articles
WHERE issue_id IN (
    SELECT id
    FROM issues
    WHERE (
        id >= '20260430-1400-4001-8000-000000000001'::uuid
        AND id <= '20260430-1400-4001-8000-000000000010'::uuid
    )
    OR (
        id >= '20260430-1400-5001-8000-000000000001'::uuid
        AND id <= '20260430-1400-5001-8000-000000000020'::uuid
    )
);

INSERT INTO issue_summary_articles (issue_id, article_id, source_rank)
SELECT seed_links.issue_id::uuid, articles.id, seed_links.source_rank
FROM (
    VALUES
        ('20260430-1400-5001-8000-000000000001', 'https://wsau.com/2026/04/29/south-korea-exports-seen-rising-sharply-again-in-april-on-chip-boom-reuters-poll/', 1),
        ('20260430-1400-5001-8000-000000000002', 'https://think.ing.com/snaps/korean-gdp-surged-with-an-expected-slowdown-2026-growth-outlook-is-now-higher/', 1),
        ('20260430-1400-5001-8000-000000000003', 'https://koreajoongangdaily.joins.com/news/2026-04-29/business/finance/Kospi-hits-new-record-to-approach-6700-as-investors-bet-on-chip-demand/2581196', 1),
        ('20260430-1400-5001-8000-000000000004', 'https://www.ajupress.com/view/20260428182170049', 1),
        ('20260430-1400-5001-8000-000000000004', 'https://www.korea.net/NewsFocus/Business/view?articleId=291497', 2),
        ('20260430-1400-5001-8000-000000000005', 'https://apnews.com/article/38e7a5030d3688850d3e8d8baf240f58', 1),
        ('20260430-1400-5001-8000-000000000006', 'https://www.tomshardware.com/tech-industry/big-tech/union-rally-causes-samsung-fab-production-to-plummet-by-58-percent-during-night-shift-as-workers-demand-up-to-usd400-000-bonuses-updated-figures-show-over-40-000-people-attended-rally-for-better-pay-and-bonuses', 1),
        ('20260430-1400-5001-8000-000000000007', 'https://www.ajupress.com/view/20260424170570104', 1),
        ('20260430-1400-5001-8000-000000000008', 'https://www.tomshardware.com/tech-industry/sk-hynix-employees-could-receive-447000-bonuses-this-year', 1),
        ('20260430-1400-5001-8000-000000000009', 'https://apnews.com/article/ea057245a4295243128470c621555fdf', 1),
        ('20260430-1400-5001-8000-000000000010', 'https://apnews.com/article/26b90a07c792ec2ba91619cec579aaca', 1),
        ('20260430-1400-5001-8000-000000000011', 'https://apnews.com/article/098ca1f60e71fe6aa25539d8a9e14c96', 1),
        ('20260430-1400-5001-8000-000000000012', 'https://en.yna.co.kr/view/AEN20260409005400315', 1),
        ('20260430-1400-5001-8000-000000000013', 'https://apnews.com/article/3bf0f709d9066d62b1b8f6e36e48638e', 1),
        ('20260430-1400-5001-8000-000000000014', 'https://en.sedaily.com/finance/2026/04/16/foreign-investors-turn-buyers-scoop-up-samsung-and-sk-hynix', 1),
        ('20260430-1400-5001-8000-000000000015', 'https://koreajoongangdaily.joins.com/news/2026-04-02/business/economy/Inflation-likely-to-accelerate-after-April-from-high-oil-prices-BOK/2559650', 1),
        ('20260430-1400-5001-8000-000000000016', 'https://www.lemonde.fr/en/international/article/2026/04/04/in-japan-and-south-korea-macron-advocates-for-a-third-way_6752113_4.html', 1),
        ('20260430-1400-5001-8000-000000000017', 'https://www.ajupress.com/view/20260422072138887', 1),
        ('20260430-1400-5001-8000-000000000018', 'https://koreajoongangdaily.joins.com/news/2026-04-10/business/finance/BOK-keeps-benchmark-interest-rate-unchanged-as-inflation-growth-pressures-persist-on-uncertain-Iran-war-developments/2566162', 1),
        ('20260430-1400-5001-8000-000000000019', 'https://www.korea.net/NewsFocus/Business/view?articleId=291497', 1),
        ('20260430-1400-5001-8000-000000000020', 'https://www.ajupress.com/view/20260423172713863', 1)
) AS seed_links(issue_id, url, source_rank)
JOIN articles ON articles.url = seed_links.url
ON CONFLICT DO NOTHING;

INSERT INTO issue_summary_articles (issue_id, article_id, source_rank)
SELECT seed_links.issue_id::uuid, articles.id, seed_links.source_rank
FROM (
    VALUES
        ('20260430-1400-4001-8000-000000000001', 'https://wsau.com/2026/04/29/south-korea-exports-seen-rising-sharply-again-in-april-on-chip-boom-reuters-poll/', 1),
        ('20260430-1400-4001-8000-000000000001', 'https://think.ing.com/snaps/korean-gdp-surged-with-an-expected-slowdown-2026-growth-outlook-is-now-higher/', 2),
        ('20260430-1400-4001-8000-000000000002', 'https://koreajoongangdaily.joins.com/news/2026-04-29/business/finance/Kospi-hits-new-record-to-approach-6700-as-investors-bet-on-chip-demand/2581196', 1),
        ('20260430-1400-4001-8000-000000000002', 'https://www.ajupress.com/view/20260428182170049', 2),
        ('20260430-1400-4001-8000-000000000003', 'https://apnews.com/article/38e7a5030d3688850d3e8d8baf240f58', 1),
        ('20260430-1400-4001-8000-000000000003', 'https://www.tomshardware.com/tech-industry/big-tech/union-rally-causes-samsung-fab-production-to-plummet-by-58-percent-during-night-shift-as-workers-demand-up-to-usd400-000-bonuses-updated-figures-show-over-40-000-people-attended-rally-for-better-pay-and-bonuses', 2),
        ('20260430-1400-4001-8000-000000000004', 'https://www.ajupress.com/view/20260424170570104', 1),
        ('20260430-1400-4001-8000-000000000004', 'https://www.tomshardware.com/tech-industry/sk-hynix-employees-could-receive-447000-bonuses-this-year', 2),
        ('20260430-1400-4001-8000-000000000005', 'https://apnews.com/article/ea057245a4295243128470c621555fdf', 1),
        ('20260430-1400-4001-8000-000000000005', 'https://apnews.com/article/26b90a07c792ec2ba91619cec579aaca', 2),
        ('20260430-1400-4001-8000-000000000006', 'https://apnews.com/article/098ca1f60e71fe6aa25539d8a9e14c96', 1),
        ('20260430-1400-4001-8000-000000000006', 'https://en.yna.co.kr/view/AEN20260409005400315', 2),
        ('20260430-1400-4001-8000-000000000007', 'https://apnews.com/article/3bf0f709d9066d62b1b8f6e36e48638e', 1),
        ('20260430-1400-4001-8000-000000000007', 'https://en.sedaily.com/finance/2026/04/16/foreign-investors-turn-buyers-scoop-up-samsung-and-sk-hynix', 2),
        ('20260430-1400-4001-8000-000000000008', 'https://koreajoongangdaily.joins.com/news/2026-04-02/business/economy/Inflation-likely-to-accelerate-after-April-from-high-oil-prices-BOK/2559650', 1),
        ('20260430-1400-4001-8000-000000000008', 'https://www.lemonde.fr/en/international/article/2026/04/04/in-japan-and-south-korea-macron-advocates-for-a-third-way_6752113_4.html', 2),
        ('20260430-1400-4001-8000-000000000009', 'https://www.ajupress.com/view/20260422072138887', 1),
        ('20260430-1400-4001-8000-000000000009', 'https://koreajoongangdaily.joins.com/news/2026-04-10/business/finance/BOK-keeps-benchmark-interest-rate-unchanged-as-inflation-growth-pressures-persist-on-uncertain-Iran-war-developments/2566162', 2),
        ('20260430-1400-4001-8000-000000000010', 'https://www.korea.net/NewsFocus/Business/view?articleId=291497', 1),
        ('20260430-1400-4001-8000-000000000010', 'https://www.ajupress.com/view/20260423172713863', 2)
) AS seed_links(issue_id, url, source_rank)
JOIN articles ON articles.url = seed_links.url
ON CONFLICT DO NOTHING;

COMMIT;
