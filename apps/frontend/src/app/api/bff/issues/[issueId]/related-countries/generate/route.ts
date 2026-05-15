import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    issueId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { issueId } = await context.params;
  const countryCode = request.nextUrl.searchParams.get("countryCode");
  const query = countryCode
    ? `?countryCode=${encodeURIComponent(countryCode)}`
    : "";

  return proxyToBackend(
    request,
    `/api/v1/issues/${issueId}/related-countries/generate${query}`,
  );
}
