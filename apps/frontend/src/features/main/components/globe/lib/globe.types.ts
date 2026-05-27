export interface CountryFeature {
  type: string;
  properties: {
    NAME: string;
    ISO_A2?: string;
    ISO_A3: string;
    ADM0_A3?: string;
    POP_EST: number;
  };
  geometry: {
    type: string;
    coordinates: number[][][] | number[][][][];
  };
}

export interface GeoJsonData {
  type: string;
  features: CountryFeature[];
}

export interface LabelData {
  id: string;
  lat: number;
  lng: number;
  issueTitle: string;
  iso: string;
  kind?: "issue" | "subIssue" | "countryTopIssue" | "relatedCountry";
  issueId?: string;
  subIssueId?: string;
  countryName?: string;
  topIssueTitle?: string;
  relatedCountryTone?: RelatedCountryLinkTone;
  flagIconUrl?: string;
  altitude?: number;
  visualScale?: number;
  rankWeight?: number;
  displayRank?: number;
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  referenceTimeIso?: string | null;
  connectorPoints?: GlobePathPoint[];
  isActive?: boolean;
  isHovered?: boolean;
  onClick?: () => void;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
}

export type GlobePathPoint = [number, number] | [number, number, number];
export type RelatedCountryLinkTone =
  | "opportunity"
  | "risk"
  | "mixed"
  | "unknown";

export interface CountryOutlinePath {
  id: string;
  kind:
    | "selected"
    | "hovered"
    | "subIssueLink"
    | "countryTopIssueCallout"
    | "relatedCountryLink";
  points: GlobePathPoint[];
  tone?: RelatedCountryLinkTone;
}

export interface PlaceSearchResult {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  primaryType?: string;
}

export type GlobeInteractiveLabelElement = HTMLDivElement & {
  __globeLabelId?: string;
  __setGlobeHovered?: (hovered: boolean) => void;
  __emitGlobeHoverStart?: () => void;
  __emitGlobeHoverEnd?: () => void;
  __emitGlobeClick?: () => void;
};

export interface SubIssueData {
  id: string;
  title: string;
  detail: string;
  summary?: string;
  background?: string;
  keywords?: string[];
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  summaryStatus?: IssueSummaryStatusData | null;
  hotScore?: number;
  relatedCountries?: RelatedCountryData[];
  summaryArticles?: ArticleSummaryData[];
  relevanceRank?: number;
  relevanceScore?: number;
}

export interface IssueData {
  id: string;
  title: string;
  summary: string;
  background?: string;
  keywords?: string[];
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
  summaryStatus?: IssueSummaryStatusData | null;
  hotScore?: number;
  relatedCountries?: RelatedCountryData[];
  summaryArticles?: ArticleSummaryData[];
  subIssues: SubIssueData[];
}

export interface RelatedCountryData {
  countryCode: string;
  countryName: string;
  role: string;
  score: number;
  evidenceArticleCount: number;
  sourceCount: number;
  evidenceType: string;
  description?: string | null;
  articles?: ArticleSummaryData[];
}

export type IssueSummaryFallbackTypeData =
  | "NORMAL"
  | "EXTRACTIVE_FALLBACK"
  | "EMPTY_FALLBACK"
  | string;

export interface IssueSummaryStatusData {
  status: string;
  displayMessage?: string | null;
  fallbackType?: IssueSummaryFallbackTypeData | null;
  failureReason?: string | null;
  failureMessage?: string | null;
  sourceArticleCount: number;
  usedArticleCount: number;
}

export type IssueSummaryGenerationState =
  | {
      status: "idle";
      code?: undefined;
      message?: undefined;
    }
  | {
      status: "loading";
      code?: undefined;
      message?: undefined;
    }
  | {
      status: "failed";
      code?: string;
      message?: string;
    };

export type CountryIssueFeedStatusKind =
  | "ready"
  | "empty"
  | "not-found"
  | "error";

export interface CountryIssueFeedStatus {
  kind: CountryIssueFeedStatusKind;
  code?: string;
  message: string;
}

export interface CountryIssueData {
  countryOverview: string;
  issues: IssueData[];
  pipelineRun?: {
    id: string;
    runAt: string;
  } | null;
  issueFeedStatus?: CountryIssueFeedStatus;
  feedScope?: "overview" | "detail";
}

export interface ArticleSummaryData {
  id: string;
  title: string;
  url: string;
  source?: string;
  sourceName?: string;
  publishedAt?: string | null;
  titleStatus?: {
    status: string;
    displayMessage: string;
  } | null;
}

export interface StarData {
  left: string;
  top: string;
  opacity: number;
  size: number;
}

export interface GlobeController {
  controls: () => {
    autoRotate: boolean;
    autoRotateSpeed: number;
    enableZoom: boolean;
    enablePan?: boolean;
    enableRotate?: boolean;
  };
  pointOfView: {
    (): { lat: number; lng: number; altitude: number };
    (
      coords: { lat: number; lng: number; altitude: number },
      transitionMs?: number,
    ): void;
  };
}
