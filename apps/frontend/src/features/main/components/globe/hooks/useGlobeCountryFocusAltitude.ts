import { useCallback, useMemo } from "react";
import {
  COUNTRY_FOCUS_ALTITUDE,
  COUNTRY_FOCUS_ALTITUDE_MAX,
  COUNTRY_FOCUS_ALTITUDE_MIN,
} from "@/features/main/components/globe/lib/globe.constants";
import { getCountryAreaScore } from "@/features/main/components/globe/lib/globe.helpers";
import type { CountryFeature } from "@/features/main/components/globe/lib/globe.types";
import {
  ISSUE_FOCUS_ALTITUDE_MAX,
  ISSUE_FOCUS_ALTITUDE_MIN,
} from "@/features/main/components/globe/lib/globeVisualization.config";

export function useGlobeCountryFocusAltitude(countries: CountryFeature[]) {
  const countryAreaStats = useMemo(() => {
    const areaByIso = new Map<string, number>();
    const logAreas: number[] = [];

    for (const country of countries) {
      const areaScore = getCountryAreaScore(country);
      areaByIso.set(country.properties.ISO_A3, areaScore);
      logAreas.push(Math.log10(areaScore + 1));
    }

    if (logAreas.length === 0) {
      return { areaByIso, minLogArea: 0, maxLogArea: 0 };
    }

    return {
      areaByIso,
      minLogArea: Math.min(...logAreas),
      maxLogArea: Math.max(...logAreas),
    };
  }, [countries]);

  const getCountryFocusAltitude = useCallback(
    (country: CountryFeature) => {
      const areaScore =
        countryAreaStats.areaByIso.get(country.properties.ISO_A3) ?? 0;
      const scoreLog = Math.log10(areaScore + 1);
      const range = countryAreaStats.maxLogArea - countryAreaStats.minLogArea;

      if (range <= 0) return COUNTRY_FOCUS_ALTITUDE;

      const normalized = (scoreLog - countryAreaStats.minLogArea) / range;
      return (
        COUNTRY_FOCUS_ALTITUDE_MIN +
        normalized * (COUNTRY_FOCUS_ALTITUDE_MAX - COUNTRY_FOCUS_ALTITUDE_MIN)
      );
    },
    [countryAreaStats],
  );

  const getIssueFocusAltitudeByCountryAltitude = useCallback(
    (countryAltitude: number) => {
      const countryRange =
        COUNTRY_FOCUS_ALTITUDE_MAX - COUNTRY_FOCUS_ALTITUDE_MIN;
      if (countryRange <= 0) return ISSUE_FOCUS_ALTITUDE_MIN;

      const clampedCountryAltitude = Math.min(
        COUNTRY_FOCUS_ALTITUDE_MAX,
        Math.max(COUNTRY_FOCUS_ALTITUDE_MIN, countryAltitude),
      );
      const normalizedCountry =
        (clampedCountryAltitude - COUNTRY_FOCUS_ALTITUDE_MIN) / countryRange;
      const issueAltitude =
        ISSUE_FOCUS_ALTITUDE_MIN +
        normalizedCountry *
          (ISSUE_FOCUS_ALTITUDE_MAX - ISSUE_FOCUS_ALTITUDE_MIN);

      return Math.min(
        ISSUE_FOCUS_ALTITUDE_MAX,
        Math.max(ISSUE_FOCUS_ALTITUDE_MIN, issueAltitude),
      );
    },
    [],
  );

  return {
    getCountryFocusAltitude,
    getIssueFocusAltitudeByCountryAltitude,
  };
}
