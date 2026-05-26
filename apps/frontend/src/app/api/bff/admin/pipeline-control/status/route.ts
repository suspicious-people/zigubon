import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

export function GET(request: NextRequest) {
  return proxyToBackend(
    request,
    `/api/admin/pipeline-control/status${request.nextUrl.search}`,
  );
}
