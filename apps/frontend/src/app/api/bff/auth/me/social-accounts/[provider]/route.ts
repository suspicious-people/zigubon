import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    provider: string;
  }>;
};

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { provider } = await context.params;
  return proxyToBackend(
    request,
    `/api/auth/me/social-accounts/${provider}${request.nextUrl.search}`,
  );
}
