import { requestBff } from "@/lib/api-client";

import type { ActiveCountry } from "@/features/country/types";
import type { ApiResponse } from "@/types/api";

export function getActiveCountriesFromServer() {
  return requestBff<ApiResponse<ActiveCountry[]>>("/countries");
}
