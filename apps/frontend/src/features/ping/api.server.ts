import { requestBff } from "@/lib/api-client";

import { AiPingApiResponse, PingApiResponse } from "@/features/ping/types";

export function getPingFromServer() {
  return requestBff<PingApiResponse>("/ping");
}

export function getAiPingFromServer() {
  return requestBff<AiPingApiResponse>("/ping/ai");
}
