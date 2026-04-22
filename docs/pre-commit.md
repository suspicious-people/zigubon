# Pre-commit 코드 품질 자동화 가이드

이 프로젝트는 루트 `.pre-commit-config.yaml`을 기준으로 커밋 직전에 변경 파일만 검사/수정합니다.

## 적용 범위

- Frontend (`apps/frontend`)
  - `prettier --write`
  - `eslint --fix`
- Backend (`apps/backend`)
  - `prettier-plugin-java` 자동 포맷
- AI Service (`apps/ai-service`)
  - `ruff check --fix`
  - `ruff format`

모든 훅은 전체 파일이 아니라 **staged(커밋 대상) 파일 기준**으로 동작합니다.

## 최초 1회 설정

1. Frontend 의존성 설치

```cmd
cd apps\frontend
pnpm install
```

2. 프로젝트 루트로 이동 후 pre-commit 설치

```cmd
cd ..\..
scripts\precommit\install.cmd
```

## 사용 방법

- 평소처럼 `git commit` 실행 시 훅이 자동 실행됩니다.
- 포맷 훅이 파일을 수정하면 커밋이 한 번 중단될 수 있습니다. 변경 내용을 확인한 뒤 다시 커밋하면 됩니다.
- 로컬 훅은 `lint/format`만 수행합니다. 테스트/빌드는 CI에서 수행합니다.
- 수동 전체 실행:

```cmd
scripts\precommit\run-all.cmd
```

- 특정 파일만 수동 실행:

```cmd
python -m pre_commit run --files apps/frontend/src/app/layout.tsx
python -m pre_commit run --files apps/backend/src/main/java/zigubon/backend/BackendApplication.java
python -m pre_commit run --files apps/ai-service/app/main.py
```

## 예외 처리

- 특정 훅만 건너뛰기:

```cmd
set SKIP=frontend-lint-format
git commit -m "temp commit"
set SKIP=
```

- 모든 훅 건너뛰기(긴급 상황 전용):

```cmd
git commit --no-verify -m "hotfix"
```

권장: `--no-verify` 사용 후에는 반드시 아래 명령으로 품질 검사를 다시 수행하세요.

```cmd
python -m pre_commit run --all-files
```
