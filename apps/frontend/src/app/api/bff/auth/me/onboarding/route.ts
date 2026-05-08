import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

export async function GET(request: NextRequest) {
  return proxyToBackend(
    request,
    `/api/auth/me/onboarding${request.nextUrl.search}`,
  );
}

export async function POST(request: NextRequest) {
  return proxyToBackend(
    request,
    `/api/auth/me/onboarding${request.nextUrl.search}`,
  );
}
