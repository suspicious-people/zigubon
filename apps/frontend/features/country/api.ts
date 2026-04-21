import { getCountryDetailFromApi } from "@/features/country/api.client";
import { getCountryDetailFromBff } from "@/features/country/api.bff";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getCountryDetail(countryCode: string) {
  return USE_BFF
    ? getCountryDetailFromBff(countryCode)
    : getCountryDetailFromApi(countryCode);
}
