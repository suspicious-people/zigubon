-- issues 상태 체계 변경: ARCHIVED 제거, INACTIVE 추가
-- ACTIVE: 이슈 살아있음 (기사 유입 중)
-- INACTIVE: 7일간 새 기사 없어 자연 소멸
-- RESOLVED: 종결 키워드 + Gemini 확인으로 명시 종결
ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_status_check;
ALTER TABLE issues ADD CONSTRAINT issues_status_check
    CHECK (status IN ('ACTIVE', 'INACTIVE', 'RESOLVED'));
