import { getGlobePointsFromApi } from "@/features/globe/api.client";
import { getGlobePointsFromBff } from "@/features/globe/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getGlobePoints() {
  return USE_BFF ? getGlobePointsFromBff() : getGlobePointsFromApi();
}
