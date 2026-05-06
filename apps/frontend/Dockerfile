# ---------- Build Stage ----------
FROM node:20-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.28.1 --activate

# 의존성 파일 먼저 복사 및 pnpm 스토어 캐시 마운트
COPY package.json pnpm-lock.yaml* ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# NEXT_PUBLIC_ 변수는 빌드 시점에 번들에 포함되어야 함
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
ENV NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
ARG NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL

# 소스 코드 복사 후 Next.js 빌드 캐시 마운트
COPY . .
RUN --mount=type=cache,target=/app/.next/cache \
    pnpm run build

# ---------- Production Stage ----------
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

# Next.js standalone 모드에서는 pnpm이나 전체 node_modules가 필요 없음
# standalone 디렉토리 내부에 실행에 필요한 최소한의 모듈이 포함됨
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# standalone 모드는 내장된 server.js로 직접 실행
CMD ["node", "server.js"]
