import { getAiPingFromApi, getPingFromApi } from "@/features/ping/api.client";
import { getAiPingFromServer, getPingFromServer } from "@/features/ping/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getPing() {
  return USE_BFF_PROXY ? getPingFromServer() : getPingFromApi();
}

export function getAiPing() {
  return USE_BFF_PROXY ? getAiPingFromServer() : getAiPingFromApi();
}
