import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

export async function GET(request: NextRequest) {
  return proxyToBackend(
    request,
    `/api/admin/overview${request.nextUrl.search}`,
  );
}
