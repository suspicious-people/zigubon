import {
  getActiveCountriesFromApi,
  getCountryDetailFromApi,
} from "@/features/country/api.client";
import {
  getActiveCountriesFromServer,
  getCountryDetailFromServer,
} from "@/features/country/api.server";
import type { ActiveCountry } from "@/features/country/types";
import { USE_BFF_PROXY } from "@/lib/constants";

export async function getActiveCountries(): Promise<ActiveCountry[]> {
  const response = USE_BFF_PROXY
    ? await getActiveCountriesFromServer()
    : await getActiveCountriesFromApi();

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "활성 국가 목록을 불러오지 못했습니다.",
    );
  }

  return response.data;
}

export function getCountryDetail(countryCode: string) {
  return USE_BFF_PROXY
    ? getCountryDetailFromServer(countryCode)
    : getCountryDetailFromApi(countryCode);
}
