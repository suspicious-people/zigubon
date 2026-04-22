import { requestBff } from "@/lib/api-client";

import { GlobeCountryPoint } from "@/features/globe/types";

export function getGlobePointsFromServer() {
  return requestBff<GlobeCountryPoint[]>("/globe");
}
