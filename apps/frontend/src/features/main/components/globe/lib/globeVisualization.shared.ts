import type {
  CountryFeature,
  RelatedCountryLinkTone,
} from "@/features/main/components/globe/lib/globe.types";
import type { ArticleItem } from "@/features/article/types";

export type RenderPolygonFeature = CountryFeature & {
  properties: CountryFeature["properties"] & {
    __layer?: "country" | "issue" | "subIssue";
    __issueId?: string;
    __subIssueId?: string;
    __arc?: number[][];
  };
};

export type RelatedCountryInfo = {
  iso: string;
  name: string;
  description?: string | null;
  role?: string;
  score?: number;
  evidenceArticleCount?: number;
  sourceCount?: number;
  evidenceType?: string;
  articles?: ArticleItem[];
};

export function getRelatedCountryLinkTone(
  country: RelatedCountryInfo,
): RelatedCountryLinkTone {
  const description = `${country.description ?? ""} ${country.role ?? ""}`
    .toLowerCase()
    .replace(/\s+/g, " ");
  const opportunityKeywords = [
    "기회",
    "기대",
    "완화",
    "회복",
    "성장",
    "수요",
    "확대",
    "호재",
    "긍정",
    "개선",
    "상승",
    "지원",
    "협력",
    "투자",
  ];
  const riskKeywords = [
    "위험",
    "리스크",
    "우려",
    "부담",
    "차질",
    "불확실",
    "압박",
    "타격",
    "악화",
    "긴장",
    "충돌",
    "하락",
    "제한",
    "피해",
    "비판",
    "논란",
    "불안",
    "감소",
    "위협",
  ];
  const opportunityScore = opportunityKeywords.filter((keyword) =>
    description.includes(keyword),
  ).length;
  const riskScore = riskKeywords.filter((keyword) =>
    description.includes(keyword),
  ).length;

  if (opportunityScore > 0 && riskScore > 0) return "mixed";
  if (opportunityScore > 0) return "opportunity";
  if (riskScore > 0) return "risk";
  return "unknown";
}

const ISO_A3_TO_A2: Record<string, string> = {
  AUS: "AU",
  BRA: "BR",
  CHN: "CN",
  DEU: "DE",
  EGY: "EG",
  FRA: "FR",
  GBR: "GB",
  IND: "IN",
  IRN: "IR",
  ISR: "IL",
  JPN: "JP",
  KOR: "KR",
  NLD: "NL",
  NOR: "NO",
  PRK: "KP",
  RUS: "RU",
  SAU: "SA",
  TWN: "TW",
  USA: "US",
  VNM: "VN",
};

export function normalizeCountryIso2(
  countryCode: string | null | undefined,
): string | null {
  const normalizedCode = countryCode?.trim().toUpperCase();
  if (!normalizedCode) return null;
  if (normalizedCode === "CN-TW") return "TW";
  if (/^[A-Z]{2}$/.test(normalizedCode)) return normalizedCode;

  return ISO_A3_TO_A2[normalizedCode] ?? null;
}

type IssueRelationRule = {
  keywords: string[];
  countries: string[];
  context: string;
};

const DEFAULT_RELATED_COUNTRIES = ["USA", "KOR", "JPN", "SAU"];

const ISSUE_RELATION_RULES: IssueRelationRule[] = [
  {
    keywords: ["반도체", "chip", "semiconductor"],
    countries: ["USA", "KOR", "JPN", "SAU"],
    context: "반도체 공급망·수요 사이클",
  },
  {
    keywords: ["수출", "물류", "공급망", "무역"],
    countries: ["KOR", "JPN", "USA", "SAU"],
    context: "글로벌 교역·물류 흐름",
  },
  {
    keywords: ["환율", "금리", "국채", "금융"],
    countries: ["USA", "JPN", "KOR", "SAU"],
    context: "환율·금리·자본시장",
  },
  {
    keywords: ["에너지", "전기요금", "탄소", "기후"],
    countries: ["SAU", "USA", "KOR", "JPN"],
    context: "에너지 가격·전환 정책",
  },
  {
    keywords: ["배터리", "전동화", "자동차"],
    countries: ["KOR", "USA", "JPN", "SAU"],
    context: "배터리·전동화 산업경쟁",
  },
  {
    keywords: ["ai", "인프라", "기술", "디지털"],
    countries: ["USA", "JPN", "KOR", "SAU"],
    context: "AI·디지털 인프라 투자",
  },
  {
    keywords: ["고용", "청년", "임금"],
    countries: ["JPN", "KOR", "USA", "SAU"],
    context: "노동시장·임금 구조",
  },
  {
    keywords: ["주택", "가계부채"],
    countries: ["USA", "KOR", "JPN", "SAU"],
    context: "부동산·가계금융 안정성",
  },
];

export const getIssueRelationContext = (issueTitle: string) => {
  const normalizedTitle = issueTitle.toLowerCase();
  const matchedRule = ISSUE_RELATION_RULES.find((rule) =>
    rule.keywords.some((keyword) =>
      normalizedTitle.includes(keyword.toLowerCase()),
    ),
  );
  return matchedRule?.context ?? "글로벌 거시·산업 연계";
};

export const getRelatedCountryCandidates = (issueTitle: string) => {
  const normalizedTitle = issueTitle.toLowerCase();
  const matchedCountries = ISSUE_RELATION_RULES.flatMap((rule) =>
    rule.keywords.some((keyword) =>
      normalizedTitle.includes(keyword.toLowerCase()),
    )
      ? rule.countries
      : [],
  );

  const baseCountries =
    matchedCountries.length > 0 ? matchedCountries : DEFAULT_RELATED_COUNTRIES;
  return Array.from(new Set(baseCountries));
};

const toCartesian = (lat: number, lng: number) => {
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const cosLat = Math.cos(latRad);
  return {
    x: cosLat * Math.cos(lngRad),
    y: Math.sin(latRad),
    z: cosLat * Math.sin(lngRad),
  };
};

export const getAngularDistanceDeg = (
  pointA: { lat: number; lng: number },
  pointB: { lat: number; lng: number },
) => {
  const a = toCartesian(pointA.lat, pointA.lng);
  const b = toCartesian(pointB.lat, pointB.lng);
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  const clampedDot = Math.max(-1, Math.min(1, dot));
  return (Math.acos(clampedDot) * 180) / Math.PI;
};

export const normalizeLongitude = (lng: number) =>
  ((((lng + 180) % 360) + 360) % 360) - 180;

export const calculateLngOffsetForRightPanel = (
  lat: number,
  altitude: number,
) => {
  const baseOffset = 25 * altitude;
  const latRad = (lat * Math.PI) / 180;
  const cosLat = Math.max(0.2, Math.cos(latRad));
  return baseOffset / cosLat;
};
