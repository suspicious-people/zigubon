-- issues 테이블에 lifecycle 상태 컬럼 추가
-- NULL = 기존 데이터 (ACTIVE로 간주), 'ACTIVE', 'RESOLVED'
ALTER TABLE issues
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_issues_status ON issues (status);
