# ---------- Build Stage ----------
FROM node:20-alpine AS builder

WORKDIR /app

RUN npm install -g pnpm

# 의존성 파일 먼저 복사 (레이어 캐시 활용)
COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile

# NEXT_PUBLIC_ 변수는 빌드 시점에 번들에 포함되어야 함
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
ENV NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
ARG NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_AI_BASE_URL
ENV NEXT_PUBLIC_AI_BASE_URL=$NEXT_PUBLIC_AI_BASE_URL

# 소스 코드 복사 후 프로덕션 빌드
COPY . .
RUN pnpm run build

# ---------- Production Stage ----------
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

RUN npm install -g pnpm

# 빌드 결과물만 복사 (빌드 잔재물 제외)
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["pnpm", "start"]
