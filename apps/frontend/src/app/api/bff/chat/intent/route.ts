import { NextRequest, NextResponse } from "next/server";

const AI_BASE_URL =
  process.env.NEXT_PUBLIC_AI_BASE_URL ?? "http://localhost:8000";

function buildAiUrl(path: string) {
  return `${AI_BASE_URL.replace(/\/+$/, "")}${path}`;
}

export async function POST(request: NextRequest) {
  const traceId =
    request.headers.get("x-chatbot-trace-id") ??
    `bff-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const requestStartedAt = performance.now();
  const body = await request.text();
  console.info(`[chatbot][bff][${traceId}] request_received`);
  const upstreamStartedAt = performance.now();
  const response = await fetch(buildAiUrl("/chat/intent-parse"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-chatbot-trace-id": traceId,
    },
    body,
    cache: "no-store",
  });
  const upstreamElapsedMs = performance.now() - upstreamStartedAt;

  const responseBody = await response.text();
  const totalElapsedMs = performance.now() - requestStartedAt;
  console.info(
    `[chatbot][bff][${traceId}] upstream_status=${response.status} upstream_ms=${upstreamElapsedMs.toFixed(1)} total_ms=${totalElapsedMs.toFixed(1)}`,
  );
  return new NextResponse(responseBody, {
    status: response.status,
    headers: {
      "content-type":
        response.headers.get("content-type") ?? "application/json",
    },
  });
}
