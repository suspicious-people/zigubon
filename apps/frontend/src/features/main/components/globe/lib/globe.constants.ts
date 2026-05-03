import type {
  CountryIssueData,
  IssueData,
} from "@/features/main/components/globe/lib/globe.types";

export const ISSUE_ENABLED_COUNTRY_CODES = [
  "KOR",
  "JPN",
  "ARE",
  "USA",
] as const;

export const ISSUE_ENABLED_COUNTRY_CODE_SET = new Set<string>(
  ISSUE_ENABLED_COUNTRY_CODES,
);

// 현재 메인/Top10/서브이슈 목업 데이터가 준비된 국가만 이슈 기능을 노출합니다.
export const MOCK_COUNTRY_CODES = ISSUE_ENABLED_COUNTRY_CODES;

export const MOCK_COUNTRY_CODE_SET = ISSUE_ENABLED_COUNTRY_CODE_SET;

export const COUNTRY_DETAIL_ZOOM_THRESHOLD = 1.15;
export const COUNTRY_ISSUE_LABEL_ZOOM_THRESHOLD = 0.4;
export const COUNTRY_FOCUS_ALTITUDE = 0.52;
export const COUNTRY_FOCUS_ALTITUDE_MIN = 0.5;
export const COUNTRY_FOCUS_ALTITUDE_MAX = 0.85;

export const HOVER_COUNTRY_COLOR = "rgba(255, 200, 100, 0.72)";
export const SELECTED_COUNTRY_COLOR = "rgba(255, 120, 120, 0.72)";
export const DEFAULT_COUNTRY_COLOR = "rgba(80, 140, 200, 0.25)";

export const COUNTRY_NAME_KO: Record<string, string> = {
  KOR: "대한민국",
  JPN: "일본",
  ARE: "아랍에미리트",
  USA: "미국",
};

export const DEFAULT_ISSUE_TITLES = [
  "정책 변화 모니터링",
  "물가/환율 변동",
  "공급망 리스크",
  "에너지 가격 동향",
  "산업 생산 지표",
  "고용/소비 흐름",
  "수출입 트렌드",
  "기술 투자 이슈",
  "환경·기후 영향",
  "금융시장 변동성",
];

export const createIssueList = (iso: string, titles: string[]): IssueData[] =>
  titles.slice(0, 10).map((title, index) => ({
    id: `${iso}-issue-${index + 1}`,
    title,
    summary: `${title} 이슈가 ${iso} 국가 지표와 지역 정책에 미치는 영향을 요약합니다.`,
    subIssues: [
      {
        id: `${iso}-issue-${index + 1}-sub-1`,
        title: "핵심 변수",
        detail: "핵심 지표 변화를 기준으로 최근 이슈 강도를 추적합니다.",
      },
      {
        id: `${iso}-issue-${index + 1}-sub-2`,
        title: "파급 효과",
        detail: "산업·시장·사회 영역에 나타나는 연쇄 영향을 정리합니다.",
      },
    ],
  }));

export const COUNTRY_ISSUES: Record<string, CountryIssueData> = {
  KOR: {
    countryOverview:
      "대한민국은 제조업 및 수출 비중이 높아 글로벌 공급망과 에너지 가격에 민감합니다.",
    issues: createIssueList("KOR", [
      "재생에너지 전환 가속",
      "반도체 수요 회복",
      "수출 물류비 부담",
      "원화 환율 변동",
      "전기요금 체계 개편",
      "배터리 공급망 재편",
      "AI 인프라 투자 확대",
      "청년 고용 불균형",
      "주택·가계부채 부담",
      "탄소국경세 대응",
    ]),
  },
  USA: {
    countryOverview:
      "미국은 달러 유동성과 금리 정책을 통해 글로벌 금융시장 방향성에 큰 영향을 줍니다.",
    issues: createIssueList("USA", [
      "고금리 장기화",
      "소비 둔화 신호",
      "국채 수급 불안",
      "빅테크 AI 투자",
      "에너지 생산 확대",
      "무역 규제 강화",
      "이민 정책 변수",
      "주택시장 조정",
      "제조업 리쇼어링",
      "대선 정책 불확실성",
    ]),
  },
  JPN: {
    countryOverview:
      "일본은 엔화 흐름과 통화정책 전환 속도가 내수·수출 균형에 중요한 변수로 작용합니다.",
    issues: createIssueList("JPN", [
      "엔화 약세 지속",
      "임금 인상 압력",
      "관광 소비 회복",
      "에너지 수입 단가",
      "반도체 장비 수출",
      "통화정책 정상화",
      "장기국채 금리 변동",
      "고령화 재정 부담",
      "자동차 전동화 경쟁",
      "지방 산업 공백",
    ]),
  },
  ARE: {
    countryOverview:
      "아랍에미리트는 에너지 전환, 물류 허브, 금융·관광 산업 흐름이 중동 시장의 주요 신호로 작용합니다.",
    issues: createIssueList("ARE", [
      "에너지 전환 투자",
      "원유 수급 조정",
      "중동 물류 허브 경쟁",
      "관광 소비 회복",
      "국부펀드 투자 확대",
      "부동산 개발 속도",
      "항공 네트워크 확장",
      "디지털 금융 규제",
      "수자원 인프라 부담",
      "지정학 리스크 관리",
    ]),
  },
};
