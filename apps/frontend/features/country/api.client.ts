import { requestBackend } from "@/lib/api-client";

import { CountryDetail } from "@/features/country/types";

export function getCountryDetailFromApi(countryCode: string) {
  return requestBackend<CountryDetail>(`/api/countries/${countryCode}`);
}
