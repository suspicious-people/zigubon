import { requestBff } from "@/lib/api-client";

import type { ActiveCountry, CountryDetail } from "@/features/country/types";
import type { ApiResponse } from "@/types/api";

export function getActiveCountriesFromServer() {
  return requestBff<ApiResponse<ActiveCountry[]>>("/countries");
}

export function getCountryDetailFromServer(countryCode: string) {
  return requestBff<CountryDetail>(`/country/${countryCode}`);
}
