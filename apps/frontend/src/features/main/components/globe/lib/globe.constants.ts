import type { CountryIssueData } from "@/features/main/components/globe/lib/globe.types";

export const ISSUE_ENABLED_COUNTRY_CODES = [
  "KOR",
  "JPN",
  "SAU",
  "USA",
] as const;

export const ISSUE_ENABLED_COUNTRY_CODE_SET = new Set<string>(
  ISSUE_ENABLED_COUNTRY_CODES,
);

export const COUNTRY_DETAIL_ZOOM_THRESHOLD = 1.15;
export const COUNTRY_ISSUE_LABEL_ZOOM_THRESHOLD = 0.4;
export const COUNTRY_FOCUS_ALTITUDE = 0.52;
export const COUNTRY_FOCUS_ALTITUDE_MIN = 0.5;
export const COUNTRY_FOCUS_ALTITUDE_MAX = 0.85;

export const HOVER_COUNTRY_COLOR = "rgba(255, 200, 100, 0.72)";
export const SELECTED_COUNTRY_COLOR = "rgba(255, 120, 120, 0.72)";
export const DEFAULT_COUNTRY_COLOR = "rgba(80, 140, 200, 0.25)";

export const COUNTRY_NAME_KO: Record<string, string> = {
  AUS: "오스트레일리아",
  BRA: "브라질",
  CHN: "중국",
  EGY: "이집트",
  GBR: "영국",
  IND: "인도",
  KOR: "대한민국",
  JPN: "일본",
  NOR: "노르웨이",
  RUS: "러시아",
  SAU: "사우디아라비아",
  TWN: "대만",
  USA: "미국",
};

export const COUNTRY_ISSUES: Record<string, CountryIssueData> = {
  KOR: {
    countryOverview:
      "대한민국은 제조업 및 수출 비중이 높아 글로벌 공급망과 에너지 가격에 민감합니다.",
    issues: [],
  },
  USA: {
    countryOverview:
      "미국은 달러 유동성과 금리 정책을 통해 글로벌 금융시장 방향성에 큰 영향을 줍니다.",
    issues: [],
  },
  JPN: {
    countryOverview:
      "일본은 엔화 흐름과 통화정책 전환 속도가 내수·수출 균형에 중요한 변수로 작용합니다.",
    issues: [],
  },
  SAU: {
    countryOverview:
      "사우디아라비아는 에너지 가격, 중동 정세, 산업 다각화 흐름이 글로벌 시장의 주요 신호로 작용합니다.",
    issues: [],
  },
};
