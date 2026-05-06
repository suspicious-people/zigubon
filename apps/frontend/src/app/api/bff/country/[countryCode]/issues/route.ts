import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    countryCode: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { countryCode } = await context.params;
  return proxyToBackend(
    request,
    `/api/v1/countries/${countryCode}/issues${request.nextUrl.search}`,
  );
}
