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

function isBinaryContentType(contentType: string | null) {
  if (!contentType) {
    return false;
  }

  return (
    contentType.startsWith("audio/") ||
    contentType.startsWith("video/") ||
    contentType.startsWith("image/") ||
    contentType === "application/octet-stream" ||
    contentType === "application/pdf"
  );
}

export async function proxyToBackend(request: NextRequest, path: string) {
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const accept = request.headers.get("accept");
  const authorization = request.headers.get("authorization");
  const cookie = request.headers.get("cookie");
  const requestId = request.headers.get("x-request-id");
  const chatbotTraceId = request.headers.get("x-chatbot-trace-id");
  if (contentType) headers.set("content-type", contentType);
  if (accept) headers.set("accept", accept);
  if (authorization) headers.set("authorization", authorization);
  if (cookie) headers.set("cookie", cookie);
  if (requestId) headers.set("x-request-id", requestId);
  if (chatbotTraceId) headers.set("x-chatbot-trace-id", chatbotTraceId);
  if (!accept) headers.set("accept", "application/json");

  const method = request.method.toUpperCase();
  const init: RequestInit = { method, headers };

  if (method !== "GET" && method !== "HEAD") {
    init.body = await request.text();
  }

  const response = await fetch(buildUrl(path), init);
  const responseContentType =
    response.headers.get("content-type") ?? "application/json";
  const body = isBinaryContentType(responseContentType)
    ? await response.arrayBuffer()
    : await response.text();
  const nextResponse = new NextResponse(body, {
    status: response.status,
  });
  nextResponse.headers.set("content-type", responseContentType);

  const contentLength = response.headers.get("content-length");
  if (contentLength) {
    nextResponse.headers.set("content-length", contentLength);
  }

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
