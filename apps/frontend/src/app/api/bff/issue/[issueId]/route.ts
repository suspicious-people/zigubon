import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    issueId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { issueId } = await context.params;
  return proxyToBackend(
    request,
    `/api/issues/${issueId}${request.nextUrl.search}`,
  );
}
