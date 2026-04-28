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
  const cookie = request.headers.get("cookie");
  const requestId = request.headers.get("x-request-id");
  const chatbotTraceId = request.headers.get("x-chatbot-trace-id");
  if (contentType) headers.set("content-type", contentType);
  if (authorization) headers.set("authorization", authorization);
  if (cookie) headers.set("cookie", cookie);
  if (requestId) headers.set("x-request-id", requestId);
  if (chatbotTraceId) headers.set("x-chatbot-trace-id", chatbotTraceId);
  headers.set("accept", "application/json");

  const method = request.method.toUpperCase();
  const init: RequestInit = { method, headers };

  if (method !== "GET" && method !== "HEAD") {
    init.body = await request.text();
  }

  const response = await fetch(buildUrl(path), init);
  const body = await response.text();
  const nextResponse = new NextResponse(body, {
    status: response.status,
  });
  nextResponse.headers.set(
    "content-type",
    response.headers.get("content-type") ?? "application/json",
  );

  const upstreamHeaders = response.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const setCookies = upstreamHeaders.getSetCookie?.() ?? [];
  if (setCookies.length > 0) {
    setCookies.forEach((setCookie) => {
      nextResponse.headers.append("set-cookie", setCookie);
    });
  } else {
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) {
      nextResponse.headers.append("set-cookie", setCookie);
    }
  }

  return nextResponse;
}
