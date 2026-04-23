import { NextRequest, NextResponse } from "next/server";
import { mapFrontendApiPathToBackend } from "@/lib/backend-path";

const BACKEND_BASE_URL =
  process.env.BFF_TARGET_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:8080";

const BACKEND_API_PREFIX =
  process.env.BFF_TARGET_API_PREFIX ??
  process.env.NEXT_PUBLIC_BACKEND_API_PREFIX ??
  "/api";

function buildUrl(path: string) {
  const backendPath = mapFrontendApiPathToBackend(path, BACKEND_API_PREFIX);
  return `${BACKEND_BASE_URL}${backendPath}`;
}

export async function proxyToBackend(request: NextRequest, path: string) {
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const authorization = request.headers.get("authorization");
  if (contentType) headers.set("content-type", contentType);
  if (authorization) headers.set("authorization", authorization);
  headers.set("accept", "application/json");

  const method = request.method.toUpperCase();
  const init: RequestInit = { method, headers };

  if (method !== "GET" && method !== "HEAD") {
    init.body = await request.text();
  }

  const response = await fetch(buildUrl(path), init);
  const body = await response.text();

  return new NextResponse(body, {
    status: response.status,
    headers: {
      "content-type":
        response.headers.get("content-type") ?? "application/json",
    },
  });
}
