#!/bin/bash
# 이 스크립트는 프로젝트 구성원 모두가 공유하는 프리푸시 훅입니다.

echo "======================================"
echo "🚀 로컬 Pre-Push 검증 시작 (빌드 및 테스트)"
echo "======================================"

# Frontend
echo "👉 프론트엔드(Next.js) 검사 중..."
cd apps/frontend || exit 1
pnpm install || { echo "❌ 프론트엔드 패키지 설치 실패"; exit 1; }
pnpm run build || { echo "❌ 프론트엔드 빌드 실패"; exit 1; }
cd ../..

# Backend
echo "👉 백엔드(Spring Boot) 빌드 중... (테스트는 GitLab CI에서 실행)"
cd apps/backend || exit 1
./gradlew build -x test || { echo "❌ 백엔드 빌드 실패"; exit 1; }
cd ../..

echo "======================================"
echo "✅ 모든 검증 통과! 서버(GitLab)로 푸시합니다..."
echo "======================================"
exit 0
