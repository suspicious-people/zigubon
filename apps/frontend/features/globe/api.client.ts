import { requestBackend } from "@/lib/api-client";

import { GlobeCountryPoint } from "@/features/globe/types";

export function getGlobePointsFromApi() {
  return requestBackend<GlobeCountryPoint[]>("/api/globe");
}
