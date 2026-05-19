import { requestBackend } from "@/lib/api-client";

import type { ActiveCountry } from "@/features/country/types";
import type { ApiResponse } from "@/types/api";

export function getActiveCountriesFromApi() {
  return requestBackend<ApiResponse<ActiveCountry[]>>("/api/countries");
}
