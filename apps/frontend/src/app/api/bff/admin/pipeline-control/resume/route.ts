import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

export function POST(request: NextRequest) {
  return proxyToBackend(request, "/api/admin/pipeline-control/resume");
}
