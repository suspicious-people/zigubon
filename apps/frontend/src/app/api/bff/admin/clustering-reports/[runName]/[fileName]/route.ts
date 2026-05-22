import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    fileName: string;
    runName: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { fileName, runName } = await context.params;
  return proxyToBackend(
    request,
    `/api/admin/clustering-reports/${encodeURIComponent(runName)}/${encodeURIComponent(fileName)}${request.nextUrl.search}`,
  );
}
