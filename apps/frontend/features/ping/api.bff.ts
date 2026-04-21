import { requestBff } from "@/lib/api-client";

import { AiPingApiResponse, PingApiResponse } from "@/features/ping/types";

export function getPingFromBff() {
  return requestBff<PingApiResponse>("/ping");
}

export function getAiPingFromBff() {
  return requestBff<AiPingApiResponse>("/ping/ai");
}
