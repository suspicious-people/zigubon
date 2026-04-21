import { getAiPingFromApi, getPingFromApi } from "@/features/ping/api.client";
import { getAiPingFromBff, getPingFromBff } from "@/features/ping/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getPing() {
  return USE_BFF ? getPingFromBff() : getPingFromApi();
}

export function getAiPing() {
  return USE_BFF ? getAiPingFromBff() : getAiPingFromApi();
}
