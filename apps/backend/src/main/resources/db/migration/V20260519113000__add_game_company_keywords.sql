INSERT INTO company_keywords (category, code, name_ko, sort_order)
VALUES
    ('INDUSTRY', 'GAME', '게임', 105),
    ('BUSINESS_MODEL', 'GAME_DEVELOPMENT_PUBLISHING', '게임 개발/퍼블리싱', 95),
    ('BUSINESS_MODEL', 'LIVE_SERVICE_OPERATION', '라이브 서비스 운영', 100),
    ('BUSINESS_MODEL', 'CONTENT_IP_LICENSING', '콘텐츠 IP/라이선싱', 105),
    ('CUSTOMER', 'GAMER_PLAYER', '게이머/플레이어', 90),
    ('CUSTOMER', 'CREATOR_STREAMER', '크리에이터/스트리머', 100),
    ('SENSITIVE_ISSUE', 'PROBABILITY_ITEM_REGULATION', '확률형 아이템/게임 규제', 70),
    ('SENSITIVE_ISSUE', 'GAME_RATING_REVIEW', '게임 심의/연령등급', 80),
    ('RISK', 'LIVE_SERVICE_INCIDENT', '라이브 서비스 장애 리스크', 80),
    ('RISK', 'GAME_REGULATORY_RISK', '게임 규제 리스크', 90),
    ('RISK', 'IP_REPUTATION_RISK', 'IP/평판 리스크', 100),
    ('OPPORTUNITY', 'NEW_GAME_RELEASE', '신작 출시', 70),
    ('OPPORTUNITY', 'LIVE_SERVICE_GROWTH', '라이브 서비스 성장', 80),
    ('OPPORTUNITY', 'IP_EXPANSION', 'IP 확장', 90),
    ('OPPORTUNITY', 'ESPORTS_COMMUNITY_GROWTH', 'e스포츠/커뮤니티 성장', 100)
ON CONFLICT (category, code) DO UPDATE
SET name_ko = EXCLUDED.name_ko,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE,
    updated_at = NOW();
