import { requestBackend } from "@/lib/api-client";

import { AiPingApiResponse, PingApiResponse } from "@/features/ping/types";

export function getPingFromApi() {
  return requestBackend<PingApiResponse>("/api/ping");
}

export function getAiPingFromApi() {
  return requestBackend<AiPingApiResponse>("/api/ping/ai");
}
