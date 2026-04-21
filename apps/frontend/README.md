# Frontend (Next.js)

## 실행 방법 (로컬)

1. `.env.local` 파일 직접 생성:
- `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_AI_BASE_URL`
- `NEXT_PUBLIC_USE_BFF`
- `BFF_TARGET_BASE_URL`
- `NEXT_PUBLIC_BACKEND_API_PREFIX` (선택, 기본값: `/api`)
- `BFF_TARGET_API_PREFIX` (선택, 기본값: `NEXT_PUBLIC_BACKEND_API_PREFIX` 사용, 미설정 시 `/api`)

2. 의존성 설치 + 개발 서버 실행:

```cmd
pnpm install
pnpm dev
```

접속: `http://localhost:3000`

기본 dev는 안정성을 위해 webpack 모드로 실행됩니다.
Turbopack 테스트가 필요하면:

```cmd
pnpm dev:turbo
```

## API 호출 구조

Feature별 API 파일 분리:

- `api.client.ts`: 백엔드 직접 호출
- `api.bff.ts`: Next BFF (`/api/bff/*`) 경유 호출
- `api.ts`: `NEXT_PUBLIC_USE_BFF` 값으로 라우팅

예시 위치:

- `features/issue/api.client.ts`
- `features/issue/api.bff.ts`
- `features/issue/api.ts`
