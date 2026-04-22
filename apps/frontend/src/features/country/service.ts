import { getCountryDetailFromApi } from "@/features/country/api.client";
import { getCountryDetailFromServer } from "@/features/country/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getCountryDetail(countryCode: string) {
  return USE_BFF_PROXY
    ? getCountryDetailFromServer(countryCode)
    : getCountryDetailFromApi(countryCode);
}
