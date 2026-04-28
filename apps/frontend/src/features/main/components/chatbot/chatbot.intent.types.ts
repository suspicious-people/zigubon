import type { IssueData } from "@/features/main/components/globe.types";

export type IntentType =
  | "GREETING"
  | "CLOSE_MODAL"
  | "PERSONAL_ISSUE"
  | "WORLD_TOP_ISSUE"
  | "WEATHER"
  | "COUNTRY_ISSUE_LIST"
  | "COUNTRY_ISSUE_DETAIL"
  | "UNKNOWN";

export type CountryCatalogItem = {
  countryId: string;
  countryName: string;
  aliases: string[];
  issues: IssueData[];
};

export type IssueReferenceType = "number" | "title" | "none";

export type IssueMatchResult = {
  issue: IssueData | null;
  issueNumber: number | null;
  referenceType: IssueReferenceType;
  matchedTitle: string | null;
};

type BaseIntent = {
  type: IntentType;
  rawInput: string;
};

export type PersonalIssueIntent = BaseIntent & {
  type: "PERSONAL_ISSUE";
};

export type GreetingIntent = BaseIntent & {
  type: "GREETING";
};

export type CloseModalIntent = BaseIntent & {
  type: "CLOSE_MODAL";
};

export type WorldTopIssueIntent = BaseIntent & {
  type: "WORLD_TOP_ISSUE";
};

export type WeatherIntent = BaseIntent & {
  type: "WEATHER";
  locationName: string | null;
  needsLocation: boolean;
};

export type CountryIssueListIntent = BaseIntent & {
  type: "COUNTRY_ISSUE_LIST";
  country: CountryCatalogItem | null;
};

export type CountryIssueDetailIntent = BaseIntent & {
  type: "COUNTRY_ISSUE_DETAIL";
  country: CountryCatalogItem | null;
  issue: IssueData | null;
  issueNumber: number | null;
  referenceType: IssueReferenceType;
  requestedIssueName: string | null;
};

export type UnknownIntent = BaseIntent & {
  type: "UNKNOWN";
};

export type ChatIntent =
  | GreetingIntent
  | CloseModalIntent
  | PersonalIssueIntent
  | WorldTopIssueIntent
  | WeatherIntent
  | CountryIssueListIntent
  | CountryIssueDetailIntent
  | UnknownIntent;

export type DetectChatIntentOptions = {
  activeCountryId?: string | null;
  previousIntentType?: IntentType | null;
  previousWeatherLocationName?: string | null;
  countryCatalog: CountryCatalogItem[];
  countryCatalogById: Map<string, CountryCatalogItem>;
};

export type ChatIntentDetector = {
  detect: (input: string, options: DetectChatIntentOptions) => ChatIntent;
};
