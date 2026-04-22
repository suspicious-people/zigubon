import { getGlobePointsFromApi } from "@/features/globe/api.client";
import { getGlobePointsFromServer } from "@/features/globe/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getGlobePoints() {
  return USE_BFF_PROXY ? getGlobePointsFromServer() : getGlobePointsFromApi();
}
