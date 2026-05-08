import {
  COUNTRY_ISSUES,
  COUNTRY_NAME_KO,
} from "@/features/main/components/globe.constants";
import type { ActiveCountry } from "@/features/country/types";
import {
  fuzzyBestMatch,
  type FuzzyCandidate,
} from "@/features/main/components/chatbot/intent/chatbot.fuzzy";
import type { CountryCatalogItem } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import { stripOrdinalText } from "@/features/main/components/chatbot/intent/chatbot.ordinal";
import { ISSUE_DATE_TEXT_REGEX } from "@/features/main/components/chatbot/intent/chatbot.intent.regex";
import {
  normalizeCompact,
  normalizeCountryLookupText,
  stripTrailingParticles,
} from "@/features/main/components/chatbot/intent/chatbot.text-normalizer";

const COUNTRY_ALIAS_OVERRIDES: Record<string, string[]> = {
  KOR: ["한국", "남한", "코리아"],
  USA: ["미국", "usa", "us", "america", "unitedstates"],
  JPN: ["일본", "japan"],
  SAU: ["사우디", "사우디아라비아", "saudi", "saudiarabia", "ksa"],
};

const COUNTRY_FUZZY_THRESHOLD = 0.68;

function normalizeText(value: string) {
  return normalizeCompact(value);
}

export function buildCountryCatalog(
  activeCountries?: ActiveCountry[],
): CountryCatalogItem[] {
  const countries =
    activeCountries !== undefined
      ? activeCountries.map((country) => ({
          countryId: country.countryCode,
          countryName: country.name,
          iso2: country.iso2,
          nameEn: country.nameEn,
        }))
      : Object.keys(COUNTRY_ISSUES).map((countryId) => ({
          countryId,
          countryName: COUNTRY_NAME_KO[countryId] ?? countryId,
          iso2: undefined,
          nameEn: undefined,
        }));

  return countries.map((country) => {
    const { countryId, countryName } = country;
    const countryIssueData = COUNTRY_ISSUES[countryId] ?? {
      countryOverview: "",
      issues: [],
    };
    const normalizedName = countryName.replace(/\s+/g, "");
    const aliases = Array.from(
      new Set([
        countryName,
        normalizedName,
        countryId,
        countryId.toLowerCase(),
        country.iso2,
        country.iso2?.toLowerCase(),
        country.nameEn,
        country.nameEn?.replace(/\s+/g, ""),
        country.nameEn?.toLowerCase(),
        country.nameEn?.toLowerCase().replace(/\s+/g, ""),
        ...(COUNTRY_ALIAS_OVERRIDES[countryId] ?? []),
      ].filter((alias): alias is string => Boolean(alias))),
    );

    return {
      countryId,
      countryName,
      aliases,
      issues: countryIssueData.issues,
    };
  });
}

export function resolveCountryFromInput(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  return resolveCountriesFromInput(input, countryCatalog)[0] ?? null;
}

export function resolveCountriesFromInput(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const normalizedInput = normalizeText(input);
  const matchedCountries = countryCatalog
    .map((country) => {
      const bestAliasMatch = country.aliases
        .slice()
        .sort((left, right) => right.length - left.length)
        .reduce<{
          index: number;
          aliasLength: number;
        } | null>((bestMatch, alias) => {
          const normalizedAlias = normalizeText(alias);
          if (normalizedAlias.length < 2) {
            return bestMatch;
          }

          const index = normalizedInput.indexOf(normalizedAlias);
          if (index < 0) {
            return bestMatch;
          }

          if (
            !bestMatch ||
            index < bestMatch.index ||
            (index === bestMatch.index &&
              normalizedAlias.length > bestMatch.aliasLength)
          ) {
            return {
              index,
              aliasLength: normalizedAlias.length,
            };
          }

          return bestMatch;
        }, null);

      return bestAliasMatch
        ? {
            country,
            index: bestAliasMatch.index,
            aliasLength: bestAliasMatch.aliasLength,
          }
        : null;
    })
    .filter(
      (
        match,
      ): match is {
        country: CountryCatalogItem;
        index: number;
        aliasLength: number;
      } => match !== null,
    )
    .sort(
      (left, right) =>
        left.index - right.index || right.aliasLength - left.aliasLength,
    );

  const exactCountries = matchedCountries.map((match) => match.country);
  if (exactCountries.length > 0) {
    return exactCountries;
  }

  return resolveFuzzyCountriesFromInput(input, countryCatalog);
}

function buildCountryFuzzyCandidates(
  countryCatalog: CountryCatalogItem[],
): Array<FuzzyCandidate<CountryCatalogItem>> {
  return countryCatalog.map((country) => ({
    label: country.countryName,
    value: country,
    aliases: country.aliases,
  }));
}

function getCountryFuzzyFragments(input: string) {
  const normalized = normalizeCountryLookupText(
    stripOrdinalText(input).replace(ISSUE_DATE_TEXT_REGEX, " "),
  );
  const fragments = normalized
    .split(/\s+/)
    .map(stripTrailingParticles)
    .filter((fragment) => normalizeText(fragment).length >= 2);
  const compact = normalizeText(normalized);

  if (compact.length >= 2) {
    fragments.push(compact);
  }

  return Array.from(new Set(fragments));
}

function resolveFuzzyCountriesFromInput(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const candidates = buildCountryFuzzyCandidates(countryCatalog);
  const matches = getCountryFuzzyFragments(input)
    .map((fragment, index) => {
      const match = fuzzyBestMatch(
        fragment,
        candidates,
        COUNTRY_FUZZY_THRESHOLD,
      );
      return match
        ? {
            country: match.candidate.value,
            index,
            score: match.score,
          }
        : null;
    })
    .filter(
      (
        match,
      ): match is {
        country: CountryCatalogItem;
        index: number;
        score: number;
      } => match !== null,
    )
    .sort(
      (left, right) => left.index - right.index || right.score - left.score,
    );

  const seenCountryIds = new Set<string>();
  return matches
    .map((match) => match.country)
    .filter((country) => {
      if (seenCountryIds.has(country.countryId)) {
        return false;
      }

      seenCountryIds.add(country.countryId);
      return true;
    });
}

export function getCountryFromContext(
  activeCountryId: string | null | undefined,
  countryCatalogById: Map<string, CountryCatalogItem>,
) {
  if (!activeCountryId) {
    return null;
  }

  return countryCatalogById.get(activeCountryId) ?? null;
}
