import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{ fileName: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { fileName } = await context.params;
  return proxyToBackend(
    request,
    `/api/admin/clustering-reports/monitor/${encodeURIComponent(fileName)}`,
  );
}
