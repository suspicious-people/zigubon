export type WorldTopIssueScore = number;

export type WorldTopIssueApiCountry = {
  countryCode: string;
  countryName: string;
};

export type WorldTopIssueApiItem = {
  issueId: string;
  issueTitle: string;
  issueSummary: string;
  category: string;
  primaryCountryCode: string;
  primaryCountryName: string;
  majorCountries: WorldTopIssueApiCountry[];
  importanceScore: WorldTopIssueScore;
  impactScore: WorldTopIssueScore;
};

export type WorldTopIssuesApiResponse = {
  generatedAt: string;
  issues: WorldTopIssueApiItem[];
};

export type WorldTopIssueCountry = {
  code: string;
  name: string;
};

export type WorldTopIssue = {
  id: string;
  title: string;
  summary: string;
  category: string;
  primaryCountry: WorldTopIssueCountry;
  majorCountries: WorldTopIssueCountry[];
  importanceScore: WorldTopIssueScore;
  impactScore: WorldTopIssueScore;
};

export type WorldTopIssuesStatus = "loading" | "success" | "empty" | "error";

export type WorldTopIssuesMockScenario =
  | "success"
  | "loading"
  | "empty"
  | "error";

export const normalizeWorldTopIssueScore = (value: number) =>
  Math.min(100, Math.max(0, Math.round(value)));

const mapWorldTopIssueCountryFromApi = (
  country: WorldTopIssueApiCountry,
): WorldTopIssueCountry => ({
  code: country.countryCode,
  name: country.countryName,
});

export const mapWorldTopIssueFromApi = (
  item: WorldTopIssueApiItem,
): WorldTopIssue => {
  const primaryCountry: WorldTopIssueCountry = {
    code: item.primaryCountryCode,
    name: item.primaryCountryName,
  };

  const mappedMajorCountries = item.majorCountries.map((country) =>
    mapWorldTopIssueCountryFromApi(country),
  );

  const hasPrimaryCountry = mappedMajorCountries.some(
    (country) => country.code === primaryCountry.code,
  );

  return {
    id: item.issueId,
    title: item.issueTitle,
    summary: item.issueSummary,
    category: item.category,
    primaryCountry,
    majorCountries: hasPrimaryCountry
      ? mappedMajorCountries
      : [primaryCountry, ...mappedMajorCountries],
    importanceScore: normalizeWorldTopIssueScore(item.importanceScore),
    impactScore: normalizeWorldTopIssueScore(item.impactScore),
  };
};

export const mapWorldTopIssuesFromApi = (
  response: WorldTopIssuesApiResponse,
): WorldTopIssue[] =>
  response.issues.map((issue) => mapWorldTopIssueFromApi(issue));
