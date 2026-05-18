import { useEffect, useMemo, useState } from "react";
import { getActiveCountries } from "@/features/country/service";
import type { ActiveCountry } from "@/features/country/types";
import { getCountryIssueFeed } from "@/features/issue/service";
import { buildCountryCatalog } from "@/features/main/components/chatbot/intent/chatbot.intent.country";
import type { CountryCatalogItem } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import { mapCountryIssueFeedToCountryIssueData } from "@/features/main/components/globe/lib/globeVisualization.issues";
import { useIssueStore } from "@/store/issue-store";

type CountryIssueCatalogEntry = {
  issues: CountryCatalogItem["issues"];
  queryKey: string;
};

type CountryIssueCatalogById = Record<string, CountryIssueCatalogEntry>;

function buildIssueCatalogQueryKey(countryId: string, asOf: string | null) {
  return `${countryId.toUpperCase()}:${asOf ?? "latest"}`;
}

export function useChatbotCountryCatalog(selectedDateTimeIso: string | null) {
  const [activeCountries, setActiveCountries] = useState<
    ActiveCountry[] | undefined
  >(undefined);
  const baseCountryCatalog = useMemo(
    () => buildCountryCatalog(activeCountries),
    [activeCountries],
  );
  const [apiIssueCatalogByCountryId, setApiIssueCatalogByCountryId] =
    useState<CountryIssueCatalogById>({});
  const countryIssueByIso = useIssueStore((state) => state.countryIssueByIso);
  const countryIssueQueryKeyByIso = useIssueStore(
    (state) => state.countryIssueQueryKeyByIso,
  );

  const countryCatalog = useMemo(
    () =>
      baseCountryCatalog.map((country) => ({
        ...country,
        issues:
          countryIssueQueryKeyByIso[country.countryId.toUpperCase()] ===
            buildIssueCatalogQueryKey(country.countryId, selectedDateTimeIso) &&
          countryIssueByIso[country.countryId.toUpperCase()]
            ? countryIssueByIso[country.countryId.toUpperCase()].issues
            : apiIssueCatalogByCountryId[country.countryId]?.queryKey ===
                buildIssueCatalogQueryKey(
                  country.countryId,
                  selectedDateTimeIso,
                )
              ? apiIssueCatalogByCountryId[country.countryId].issues
              : country.issues,
      })),
    [
      apiIssueCatalogByCountryId,
      baseCountryCatalog,
      countryIssueByIso,
      countryIssueQueryKeyByIso,
      selectedDateTimeIso,
    ],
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
        const normalizedCountryId = country.countryId.toUpperCase();
        const queryKey = buildIssueCatalogQueryKey(
          normalizedCountryId,
          selectedDateTimeIso,
        );
        const {
          countryIssueByIso: latestCountryIssueByIso,
          countryIssueQueryKeyByIso: latestCountryIssueQueryKeyByIso,
        } = useIssueStore.getState();
        const cachedCountryIssue = latestCountryIssueByIso[normalizedCountryId];

        if (
          cachedCountryIssue &&
          latestCountryIssueQueryKeyByIso[normalizedCountryId] === queryKey
        ) {
          return {
            countryId: country.countryId,
            queryKey,
            issues: cachedCountryIssue.issues,
          };
        }

        const feed = await getCountryIssueFeed(country.countryId, {
          asOf: selectedDateTimeIso,
        });
        return {
          countryId: country.countryId,
          queryKey,
          issues: mapCountryIssueFeedToCountryIssueData(feed).issues,
        };
      }),
    ).then((results) => {
      if (cancelled) return;

      const nextIssueCatalogByCountryId: CountryIssueCatalogById = {};

      for (const result of results) {
        if (result.status !== "fulfilled") continue;
        nextIssueCatalogByCountryId[result.value.countryId] = {
          issues: result.value.issues,
          queryKey: result.value.queryKey,
        };
      }

      setApiIssueCatalogByCountryId(nextIssueCatalogByCountryId);
    });

    return () => {
      cancelled = true;
    };
  }, [baseCountryCatalog, selectedDateTimeIso]);

  return {
    countryCatalog,
    countryCatalogById,
  };
}
