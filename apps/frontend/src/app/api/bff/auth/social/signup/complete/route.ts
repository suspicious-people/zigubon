import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

export async function POST(request: NextRequest) {
  return proxyToBackend(request, "/api/auth/social/signup/complete");
}
