import { requestBff } from "@/lib/api-client";

import { CountryDetail } from "@/features/country/types";

export function getCountryDetailFromBff(countryCode: string) {
  return requestBff<CountryDetail>(`/country/${countryCode}`);
}
