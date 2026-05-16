import type { PersonaPerspectiveType, SignupProfile } from "@/store/auth-store";
import { toCompanyKeywordSelections } from "@/features/onboarding/company-context-keywords";

export type OnboardingOption = {
  code: string;
  label: string;
  description?: string;
  emoji?: string;
};

export type OnboardingGroup = {
  code: string;
  title: string;
  emoji?: string;
  options: OnboardingOption[];
};

export const CAREER_STATUS_OPTIONS: OnboardingOption[] = [
  { code: "STUDENT", label: "학생", emoji: "🎓" },
  { code: "JOB_SEEKER", label: "취업준비생", emoji: "💼" },
  { code: "EMPLOYED", label: "직장인", emoji: "🏢" },
  { code: "FREELANCER", label: "프리랜서", emoji: "🧑‍💻" },
  { code: "SELF_EMPLOYED", label: "자영업자 / 사업자", emoji: "🏪" },
  { code: "STARTUP_PREPARING", label: "창업 준비 중", emoji: "🚀" },
  { code: "STARTUP_EMPLOYEE", label: "스타트업 종사자", emoji: "🌱" },
  { code: "CAREER_TRANSITION", label: "이직 준비 중", emoji: "🔄" },
  { code: "ON_LEAVE", label: "휴직", emoji: "🌙" },
  { code: "UNEMPLOYED", label: "무직", emoji: "🧭" },
  { code: "CAREGIVING_HOMEMAKER", label: "전업 / 돌봄", emoji: "🏠" },
  { code: "RETIRED", label: "은퇴", emoji: "🌿" },
  { code: "OTHER", label: "기타", emoji: "✨" },
];

export const EXPLANATION_LEVEL_OPTIONS: OnboardingOption[] = [
  { code: "GENERAL", label: "핵심 중심으로" },
  { code: "EASY", label: "쉽게 풀어서" },
];

export const ROLE_OPTIONS: OnboardingOption[] = [
  {
    code: "ROLE_TECH_ENGINEERING",
    label: "기술 / 개발 / 엔지니어링",
    emoji: "💻",
  },
  { code: "ROLE_STRATEGY_BD", label: "기획 / 전략 / 사업개발", emoji: "🧭" },
  {
    code: "ROLE_MARKETING_SALES_BRANDING",
    label: "마케팅 / 세일즈 / 브랜딩",
    emoji: "📣",
  },
  {
    code: "ROLE_DESIGN_CREATIVE_CONTENT",
    label: "디자인 / 창작 / 콘텐츠 제작",
    emoji: "🎨",
  },
  { code: "ROLE_OPERATIONS_ADMIN", label: "운영 / 관리 / 사무", emoji: "🗂️" },
  {
    code: "ROLE_FINANCE_ACCOUNTING_DATA",
    label: "재무 / 회계 / 데이터 분석",
    emoji: "📊",
  },
  {
    code: "ROLE_INVESTMENT_ASSET_MANAGEMENT",
    label: "투자 / 자산관리",
    emoji: "📈",
  },
  { code: "ROLE_RESEARCH_LEARNING_EXAM", label: "연구 / 학습", emoji: "🔬" },
  { code: "ROLE_EDUCATION_TEACHING", label: "교육 / 강의", emoji: "📚" },
  { code: "ROLE_MEDICAL_HEALTHCARE", label: "의료 / 보건", emoji: "🩺" },
  {
    code: "ROLE_LEGAL_COMPLIANCE",
    label: "법률 / 규제 / 컴플라이언스",
    emoji: "⚖️",
  },
  { code: "ROLE_PUBLIC_ADMINISTRATION", label: "공공 / 행정", emoji: "🏛️" },
  { code: "ROLE_JOURNALISM_RESEARCH", label: "언론 / 리서치", emoji: "📰" },
  { code: "ROLE_COUNSELING_WELFARE", label: "상담 / 복지", emoji: "🤝" },
  { code: "ROLE_PRODUCTION_FIELD_TECH", label: "생산 / 현장", emoji: "🛠️" },
  {
    code: "ROLE_BUSINESS_STORE_OPERATION",
    label: "사업 / 매장 운영",
    emoji: "🏪",
  },
  { code: "ROLE_JOB_CAREER_SEARCH", label: "구직 / 진로 탐색", emoji: "🔎" },
  { code: "ROLE_NONE", label: "특정 활동 없음", emoji: "🌙" },
  { code: "ROLE_OTHER", label: "기타", emoji: "✨" },
];

export const INITIAL_INTEREST_OPTIONS: OnboardingOption[] = [
  {
    code: "INTEREST_TECH_AI",
    label: "기술/AI",
    description: "AI, 빅테크, 반도체, 보안",
    emoji: "🤖",
  },
  {
    code: "INTEREST_ECONOMY_ASSETS",
    label: "경제/자산",
    description: "금리, 환율, 주식, 부동산",
    emoji: "💹",
  },
  {
    code: "INTEREST_REGIONS_INTERNATIONAL",
    label: "지역/국제사회",
    description: "외교, 무역, 공급망, 분쟁",
    emoji: "🌐",
  },
  {
    code: "INTEREST_CLIMATE_ENERGY",
    label: "기후/환경/에너지",
    description: "환경오염, 기후위기, 전력, 배터리, 식량",
    emoji: "🌱",
  },
  {
    code: "INTEREST_CULTURE_LIFESTYLE_GENERAL",
    label: "문화/라이프스타일",
    description: "콘텐츠, 소비, 관광, 스포츠",
    emoji: "🎬",
  },
  {
    code: "INTEREST_SOCIETY_POLICY_REGULATION",
    label: "사회/정책/규제",
    description: "법/제도, 교육, 노동, 개인정보",
    emoji: "⚖️",
  },
  {
    code: "INTEREST_HEALTH_MEDICAL",
    label: "건강/의료",
    description: "의료제도, 건강정보, 바이오, 고령화, 돌봄",
    emoji: "🩺",
  },
  {
    code: "INTEREST_SAFETY_DISASTER",
    label: "안전/재난",
    description: "재난, 치안, 사이버 위협, 자원안보",
    emoji: "🛡️",
  },
];

export const INITIAL_ASSET_OPTIONS: OnboardingOption[] = [
  { code: "ASSET_DOMESTIC_STOCK", label: "국내 주식" },
  { code: "ASSET_GLOBAL_STOCK", label: "미국/해외 주식" },
  { code: "ASSET_CRYPTO", label: "가상자산" },
  { code: "ASSET_FX_GOLD_COMMODITY", label: "환율/금/원자재" },
  { code: "ASSET_BONDS_RATES_DEPOSITS", label: "채권/금리/예적금" },
  { code: "ASSET_REAL_ESTATE_REITS", label: "부동산/리츠" },
];

export const INTEREST_GROUPS: OnboardingGroup[] = [
  {
    code: "INTEREST_TECH_AI",
    title: "기술/AI",
    emoji: "🤖",
    options: [
      {
        code: "INTEREST_GENERATIVE_AI_REGULATION",
        label: "생성형 AI & 글로벌 규제",
      },
      {
        code: "INTEREST_SEMICONDUCTOR_SUPREMACY",
        label: "글로벌 반도체 패권 경쟁",
      },
      {
        code: "INTEREST_WEB3_CRYPTO_ECOSYSTEM",
        label: "Web3 & 가상자산 생태계",
      },
      {
        code: "INTEREST_US_BIG_TECH_REGULATION",
        label: "미국 빅테크 실적 & 독점 규제",
      },
      {
        code: "INTEREST_SPACE_AEROSPACE_MOBILITY",
        label: "우주 항공 & 미래 모빌리티",
      },
    ],
  },
  {
    code: "INTEREST_ECONOMY_ASSETS",
    title: "경제/자산",
    emoji: "💹",
    options: [
      { code: "INTEREST_FED_GLOBAL_RATES", label: "미국 연준 & 글로벌 금리" },
      { code: "INTEREST_FX_VOLATILITY", label: "환율 변동성 & 외환 시장" },
      {
        code: "INTEREST_COMMODITY_FOOD_PRICES",
        label: "국제 원자재 & 식량 가격",
      },
      {
        code: "INTEREST_GLOBAL_REITS_INFRA",
        label: "글로벌 부동산 & 인프라 리츠",
      },
      {
        code: "INTEREST_BITCOIN_CRYPTO_MARKET",
        label: "비트코인 & 가상자산 동향",
      },
    ],
  },
  {
    code: "INTEREST_REGIONS_INTERNATIONAL",
    title: "지역/국제사회",
    emoji: "🌐",
    options: [
      {
        code: "INTEREST_US_CHINA_TRADE_TARIFFS",
        label: "미·중 무역 갈등 & 관세 정책",
      },
      {
        code: "INTEREST_MIDEAST_EUROPE_RISK",
        label: "중동·유럽 지정학 리스크",
      },
      {
        code: "INTEREST_TRADE_RESHORING_SUPPLY",
        label: "글로벌 무역 재편 & 생산 기지 이동",
      },
    ],
  },
  {
    code: "INTEREST_CLIMATE_ENERGY",
    title: "기후/환경/에너지",
    emoji: "🌱",
    options: [
      {
        code: "INTEREST_CLIMATE_EXTREME_WEATHER",
        label: "기후 위기 & 기상 이변 타격",
      },
      {
        code: "INTEREST_CLEAN_ENERGY_BATTERY",
        label: "친환경 에너지 & 2차 전지",
      },
    ],
  },
  {
    code: "INTEREST_CULTURE_LIFESTYLE_GENERAL",
    title: "문화/라이프스타일",
    emoji: "🎬",
    options: [
      {
        code: "INTEREST_K_CONTENT_ENTERTAINMENT",
        label: "K-콘텐츠 & 엔터 글로벌 진출",
      },
      {
        code: "INTEREST_LUXURY_CONSUMER_TRENDS",
        label: "글로벌 럭셔리 & 소비재 트렌드",
      },
      { code: "INTEREST_TOURISM_AIRLINES", label: "글로벌 관광 & 항공업 동향" },
    ],
  },
  {
    code: "INTEREST_SOCIETY_POLICY_REGULATION",
    title: "사회/정책/규제",
    emoji: "⚖️",
    options: [
      {
        code: "INTEREST_LABOR_MARKET_POLICY",
        label: "글로벌 노동 시장 & 정책 동향",
      },
    ],
  },
  {
    code: "INTEREST_HEALTH_MEDICAL",
    title: "건강/의료",
    emoji: "🩺",
    options: [
      {
        code: "INTEREST_GLOBAL_HEALTHCARE_AGING",
        label: "글로벌 헬스케어 & 고령화",
      },
    ],
  },
  {
    code: "INTEREST_SAFETY_DISASTER",
    title: "안전/재난",
    emoji: "🛡️",
    options: [
      {
        code: "INTEREST_RESOURCE_WEAPONIZATION_FOOD_SECURITY",
        label: "국가 자원 무기화 & 식량 안보",
      },
    ],
  },
];

export const INDUSTRY_GROUPS: OnboardingGroup[] = [
  {
    code: "INDUSTRY_IT_PLATFORM_SOFTWARE",
    title: "IT / 플랫폼 / 소프트웨어",
    options: [
      { code: "INDUSTRY_BACKEND_INFRA", label: "백엔드 / 인프라" },
      { code: "INDUSTRY_FRONTEND_APP", label: "프론트엔드 / 앱" },
      { code: "INDUSTRY_DATA_ML_AI", label: "데이터 / 머신러닝 / AI" },
      { code: "INDUSTRY_SAAS_PLATFORM", label: "SaaS / 플랫폼" },
      { code: "INDUSTRY_SECURITY", label: "보안" },
    ],
  },
  {
    code: "INDUSTRY_SEMICONDUCTOR_ELECTRONICS",
    title: "반도체 / 전자",
    options: [
      { code: "INDUSTRY_FABLESS", label: "반도체 설계" },
      { code: "INDUSTRY_FOUNDRY", label: "파운드리" },
      { code: "INDUSTRY_CHIP_EQUIPMENT_MATERIALS", label: "장비 / 소부장" },
      { code: "INDUSTRY_DISPLAY", label: "디스플레이" },
      { code: "INDUSTRY_CONSUMER_ELECTRONICS", label: "소비자 전자제품" },
    ],
  },
  {
    code: "INDUSTRY_MANUFACTURING_INDUSTRIALS",
    title: "제조 / 산업재",
    options: [
      { code: "INDUSTRY_MACHINERY_HEAVY", label: "기계 / 중공업" },
      { code: "INDUSTRY_AUTO_PARTS", label: "자동차 부품" },
      { code: "INDUSTRY_SMART_FACTORY", label: "스마트팩토리 / 자동화" },
      { code: "INDUSTRY_INDUSTRIAL_MATERIALS", label: "산업용 소재" },
    ],
  },
  {
    code: "INDUSTRY_FINANCE_INVESTMENT",
    title: "금융 / 투자",
    options: [
      { code: "INDUSTRY_BANKING", label: "은행" },
      { code: "INDUSTRY_SECURITIES_TRADING", label: "증권 / 트레이딩" },
      { code: "INDUSTRY_ASSET_MANAGEMENT_FUND", label: "자산운용 / 펀드" },
      { code: "INDUSTRY_INSURANCE", label: "보험" },
      { code: "INDUSTRY_FINTECH", label: "핀테크" },
    ],
  },
  {
    code: "INDUSTRY_ENERGY_CHEMICAL",
    title: "에너지 / 화학",
    options: [
      { code: "INDUSTRY_OIL_GAS", label: "석유 / 가스" },
      { code: "INDUSTRY_REFINING", label: "정유" },
      { code: "INDUSTRY_CHEMICAL_MATERIALS", label: "화학 소재" },
      { code: "INDUSTRY_POWER_UTILITIES", label: "전력 / 유틸리티" },
    ],
  },
  {
    code: "INDUSTRY_BIO_HEALTHCARE",
    title: "바이오 / 헬스케어",
    options: [
      { code: "INDUSTRY_PHARMA", label: "제약" },
      { code: "INDUSTRY_BIOTECH", label: "바이오 기술" },
      { code: "INDUSTRY_MEDICAL_DEVICE", label: "의료기기" },
      { code: "INDUSTRY_HEALTHCARE_SERVICE", label: "헬스케어 서비스" },
    ],
  },
  {
    code: "INDUSTRY_COMMERCE_RETAIL",
    title: "유통 / 커머스",
    options: [
      { code: "INDUSTRY_ECOMMERCE", label: "이커머스" },
      { code: "INDUSTRY_OFFLINE_RETAIL", label: "리테일 / 오프라인" },
      { code: "INDUSTRY_DISTRIBUTION_LOGISTICS", label: "물류 연계 유통" },
    ],
  },
  {
    code: "INDUSTRY_LOGISTICS_TRANSPORT",
    title: "물류 / 운송",
    options: [
      { code: "INDUSTRY_SHIPPING", label: "해운" },
      { code: "INDUSTRY_AIRLINE", label: "항공" },
      { code: "INDUSTRY_LAST_MILE", label: "택배 / 라스트마일" },
      { code: "INDUSTRY_SUPPLY_CHAIN", label: "공급망 관리" },
    ],
  },
  {
    code: "INDUSTRY_REAL_ESTATE_CONSTRUCTION",
    title: "건설 / 부동산",
    options: [
      { code: "INDUSTRY_RESIDENTIAL_REAL_ESTATE", label: "주거용 부동산" },
      { code: "INDUSTRY_COMMERCIAL_REAL_ESTATE", label: "상업용 부동산" },
      { code: "INDUSTRY_CONSTRUCTION_INFRA", label: "건설 / 인프라" },
    ],
  },
  {
    code: "INDUSTRY_MEDIA_ENTERTAINMENT",
    title: "콘텐츠 / 미디어 / 엔터",
    options: [
      { code: "INDUSTRY_BROADCAST_OTT", label: "방송 / OTT" },
      { code: "INDUSTRY_GAME", label: "게임" },
      { code: "INDUSTRY_MUSIC_FILM", label: "음악 / 영화" },
      { code: "INDUSTRY_AD_MEDIA", label: "광고 / 미디어" },
    ],
  },
  {
    code: "INDUSTRY_CONSUMER_FNB",
    title: "소비재 / 식음료",
    options: [
      { code: "INDUSTRY_FOOD_BEVERAGE", label: "식품 / 음료" },
      { code: "INDUSTRY_FASHION_BEAUTY", label: "패션 / 뷰티" },
      { code: "INDUSTRY_HOUSEHOLD_GOODS", label: "생활용품" },
    ],
  },
  {
    code: "INDUSTRY_PUBLIC_EDU_RESEARCH",
    title: "공공 / 교육 / 연구",
    options: [
      { code: "INDUSTRY_PUBLIC_AGENCY", label: "공공기관" },
      { code: "INDUSTRY_EDUCATION", label: "교육 / 학원" },
      { code: "INDUSTRY_RESEARCH_INSTITUTE", label: "연구기관" },
    ],
  },
  {
    code: "INDUSTRY_OTHER",
    title: "기타",
    options: [
      { code: "INDUSTRY_AGRICULTURE_FOOD", label: "농업 / 식량" },
      { code: "INDUSTRY_NONE", label: "특정 산업 없음" },
      { code: "INDUSTRY_ETC", label: "기타" },
    ],
  },
];

export const ASSET_GROUPS: OnboardingGroup[] = [
  {
    code: "ASSET_DOMESTIC_STOCK",
    title: "국내 주식",
    options: [
      { code: "ASSET_DOMESTIC_LARGE_CAP", label: "대형주" },
      { code: "ASSET_DOMESTIC_SMALL_MID_CAP", label: "중소형주" },
      { code: "ASSET_DOMESTIC_THEME_GROWTH", label: "테마주 / 성장주" },
      { code: "ASSET_DOMESTIC_DIVIDEND_VALUE", label: "배당주 / 가치주" },
      { code: "ASSET_DOMESTIC_ETF", label: "ETF" },
    ],
  },
  {
    code: "ASSET_US_GLOBAL_STOCK",
    title: "미국/해외 주식",
    options: [
      { code: "ASSET_US_BIG_TECH", label: "미국 빅테크" },
      { code: "ASSET_US_GENERAL_STOCK", label: "미국 일반주" },
      { code: "ASSET_GLOBAL_ETF", label: "글로벌 ETF" },
      { code: "ASSET_EMERGING_MARKET_STOCK", label: "신흥국 주식" },
      { code: "ASSET_OVERSEAS_DIVIDEND", label: "해외 배당주" },
    ],
  },
  {
    code: "ASSET_CRYPTO",
    title: "가상자산",
    options: [
      { code: "ASSET_BTC", label: "비트코인" },
      { code: "ASSET_ETH", label: "이더리움" },
      { code: "ASSET_ALTCOIN", label: "알트코인" },
      { code: "ASSET_DEFI_WEB3", label: "디파이 / Web3" },
      { code: "ASSET_NFT_METAVERSE", label: "NFT / 메타버스" },
    ],
  },
  {
    code: "ASSET_COMMODITY_FX",
    title: "환율/금/원자재",
    options: [
      { code: "ASSET_GOLD_SILVER", label: "금 / 은" },
      { code: "ASSET_OIL_ENERGY", label: "원유 / 에너지" },
      { code: "ASSET_AGRICULTURE_COMMODITY", label: "농산물" },
      { code: "ASSET_USD", label: "달러" },
      { code: "ASSET_JPY", label: "엔화" },
      { code: "ASSET_OTHER_FX", label: "기타 외화" },
    ],
  },
  {
    code: "ASSET_SAFE",
    title: "채권/금리/예적금",
    options: [
      { code: "ASSET_DEPOSIT_SAVINGS", label: "예금 / 적금" },
      { code: "ASSET_KR_BOND", label: "국내 국채" },
      { code: "ASSET_OVERSEAS_BOND", label: "해외 국채" },
      { code: "ASSET_BOND_ETF", label: "채권 ETF" },
    ],
  },
  {
    code: "ASSET_REAL_ESTATE",
    title: "부동산/리츠",
    options: [
      { code: "ASSET_KR_APARTMENT", label: "국내 아파트" },
      { code: "ASSET_COMMERCIAL_REAL_ESTATE", label: "상업용 부동산" },
      { code: "ASSET_LAND", label: "토지" },
      { code: "ASSET_OVERSEAS_REAL_ESTATE", label: "해외 부동산" },
      { code: "ASSET_REITS", label: "리츠" },
    ],
  },
];

export const ADVANCED_INTEREST_GROUPS = INTEREST_GROUPS;
export const ADVANCED_INDUSTRY_GROUPS = INDUSTRY_GROUPS;
export const ADVANCED_ASSET_GROUPS = ASSET_GROUPS;

const labelLookup = new Map<string, string>(
  [
    ...CAREER_STATUS_OPTIONS,
    ...EXPLANATION_LEVEL_OPTIONS,
    ...ROLE_OPTIONS,
    ...INITIAL_INTEREST_OPTIONS,
    ...INITIAL_ASSET_OPTIONS,
    ...INTEREST_GROUPS.flatMap((group) => group.options),
    ...INDUSTRY_GROUPS.flatMap((group) => group.options),
    ...ASSET_GROUPS.flatMap((group) => [
      { code: group.code, label: group.title },
      ...group.options,
    ]),
  ].map((option) => [option.code, option.label]),
);

const toSelectedTopics = (codes: string[]) =>
  codes.map((code) => ({
    code,
    label: labelLookup.get(code) ?? code,
  }));

export type SignupOnboardingPayload = {
  perspectiveType: PersonaPerspectiveType;
  personaName: string;
  userProfile: {
    careerStatus?: string;
    explanationLevel: SignupProfile["explanationLevel"];
  };
  jobCategories: {
    roles: ReturnType<typeof toSelectedTopics>;
    industries: ReturnType<typeof toSelectedTopics>;
  } | null;
  interestTopics: ReturnType<typeof toSelectedTopics>;
  assetTopics: ReturnType<typeof toSelectedTopics>;
  companyProfile?: {
    companyName: string;
    companyContext: string;
    keywords: ReturnType<typeof toCompanyKeywordSelections>;
  } | null;
};

const resolvePersonaName = (profile: SignupProfile) => {
  const personaName = profile.personaName.trim();
  if (personaName) return personaName;
  if (profile.perspectiveType === "COMPANY" && profile.companyName.trim()) {
    return profile.companyName.trim();
  }
  return "개인 프로필";
};

export const buildSignupOnboardingPayload = (
  profile: SignupProfile,
): SignupOnboardingPayload => {
  if (profile.perspectiveType === "COMPANY") {
    const companyName = profile.companyName.trim();
    return {
      perspectiveType: "COMPANY",
      personaName: resolvePersonaName(profile),
      companyProfile: {
        companyName,
        companyContext: profile.companyContext.trim(),
        keywords: toCompanyKeywordSelections(profile.companyKeywords),
      },
      userProfile: {
        explanationLevel: profile.explanationLevel,
      },
      jobCategories: null,
      interestTopics: [],
      assetTopics: [],
    };
  }

  return {
    perspectiveType: "PERSON",
    personaName: resolvePersonaName(profile),
    userProfile: {
      careerStatus: profile.careerStatus,
      explanationLevel: profile.explanationLevel,
    },
    jobCategories: {
      roles: toSelectedTopics(profile.roleCategoryCodes),
      industries: toSelectedTopics(profile.industryCategoryCodes),
    },
    interestTopics: toSelectedTopics(profile.interestTopicCodes),
    assetTopics: toSelectedTopics(profile.assetTopicCodes),
    companyProfile: null,
  };
};
