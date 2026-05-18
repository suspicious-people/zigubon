import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    issueId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { issueId } = await context.params;
  const search = request.nextUrl.search;
  return proxyToBackend(
    request,
    `/api/v1/issues/${issueId}/personalized-summary/generate${search}`,
  );
}
