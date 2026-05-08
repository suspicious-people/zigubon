import { requestBackend } from "@/lib/api-client";

import type { ActiveCountry, CountryDetail } from "@/features/country/types";
import type { ApiResponse } from "@/types/api";

export function getActiveCountriesFromApi() {
  return requestBackend<ApiResponse<ActiveCountry[]>>("/api/v1/countries");
}

export function getCountryDetailFromApi(countryCode: string) {
  return requestBackend<CountryDetail>(`/api/countries/${countryCode}`);
}
