import { requestBff } from "@/lib/api-client";

import { GlobeCountryPoint } from "@/features/globe/types";

export function getGlobePointsFromBff() {
  return requestBff<GlobeCountryPoint[]>("/globe");
}
