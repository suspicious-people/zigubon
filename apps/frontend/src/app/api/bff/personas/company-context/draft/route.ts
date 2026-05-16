import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

export async function POST(request: NextRequest) {
  return proxyToBackend(request, "/api/personas/company-context/draft");
}
