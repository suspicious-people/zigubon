import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    runName: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { runName } = await context.params;
  return proxyToBackend(
    request,
    `/api/admin/clustering-reports/${encodeURIComponent(runName)}${request.nextUrl.search}`,
  );
}
