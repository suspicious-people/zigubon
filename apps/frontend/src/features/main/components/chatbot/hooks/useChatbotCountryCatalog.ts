import { useEffect, useMemo, useState } from "react";
import { getActiveCountries } from "@/features/country/service";
import type { ActiveCountry } from "@/features/country/types";
import { getCountryIssueFeed } from "@/features/issue/service";
import { buildCountryCatalog } from "@/features/main/components/chatbot/intent/chatbot.intent.country";
import type { CountryCatalogItem } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import { mapCountryIssueFeedToCountryIssueData } from "@/features/main/components/globe/lib/globeVisualization.issues";

type CountryIssueCatalogById = Record<string, CountryCatalogItem["issues"]>;

export function useChatbotCountryCatalog() {
  const [activeCountries, setActiveCountries] = useState<
    ActiveCountry[] | undefined
  >(undefined);
  const baseCountryCatalog = useMemo(
    () => buildCountryCatalog(activeCountries),
    [activeCountries],
  );
  const [apiIssueCatalogByCountryId, setApiIssueCatalogByCountryId] =
    useState<CountryIssueCatalogById>({});

  const countryCatalog = useMemo(
    () =>
      baseCountryCatalog.map((country) => ({
        ...country,
        issues: apiIssueCatalogByCountryId[country.countryId] ?? country.issues,
      })),
    [apiIssueCatalogByCountryId, baseCountryCatalog],
  );

  const countryCatalogById = useMemo(
    () =>
      new Map(
        countryCatalog.map((country) => [country.countryId, country] as const),
      ),
    [countryCatalog],
  );

  useEffect(() => {
    let cancelled = false;

    getActiveCountries()
      .then((countries) => {
        if (cancelled) return;
        setActiveCountries(countries);
      })
      .catch(() => {
        if (cancelled) return;
        setActiveCountries(undefined);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled(
      baseCountryCatalog.map(async (country) => {
        const feed = await getCountryIssueFeed(country.countryId);
        return {
          countryId: country.countryId,
          issues: mapCountryIssueFeedToCountryIssueData(feed).issues,
        };
      }),
    ).then((results) => {
      if (cancelled) return;

      const nextIssueCatalogByCountryId: CountryIssueCatalogById = {};

      for (const result of results) {
        if (result.status !== "fulfilled") continue;
        nextIssueCatalogByCountryId[result.value.countryId] =
          result.value.issues;
      }

      setApiIssueCatalogByCountryId(nextIssueCatalogByCountryId);
    });

    return () => {
      cancelled = true;
    };
  }, [baseCountryCatalog]);

  return {
    countryCatalog,
    countryCatalogById,
  };
}
