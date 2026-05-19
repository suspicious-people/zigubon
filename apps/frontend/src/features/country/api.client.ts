import { requestBackend } from "@/lib/api-client";

import type {
  ActiveCountry,
  CountryPerspectiveSearchCountry,
} from "@/features/country/types";
import type { ApiResponse } from "@/types/api";

export function getActiveCountriesFromApi() {
  return requestBackend<ApiResponse<ActiveCountry[]>>("/api/countries");
}

export function getCountryPerspectiveSearchCountriesFromApi() {
  return requestBackend<ApiResponse<CountryPerspectiveSearchCountry[]>>(
    "/api/countries/perspective-search",
  );
}
