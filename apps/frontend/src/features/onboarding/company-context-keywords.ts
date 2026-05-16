import type { CompanyContextDraftResponse } from "@/features/auth/signup-company-draft";

export type CompanyExtractedContext =
  CompanyContextDraftResponse["extractedContext"];

export type CompanyKeywordSelections = {
  industries: { code: string; label: string }[];
  businessModels: { code: string; label: string }[];
  customers: { code: string; label: string }[];
  sensitiveIssues: { code: string; label: string }[];
  risks: { code: string; label: string }[];
  opportunities: { code: string; label: string }[];
};

const EMPTY_CONTEXT: CompanyExtractedContext = {
  industries: [],
  businessModel: [],
  customers: [],
  sensitiveIssues: [],
  businessRisks: [],
  opportunities: [],
};

type KeywordRule = {
  label: string;
  patterns: string[];
};

const RULES: Record<keyof CompanyExtractedContext, KeywordRule[]> = {
  industries: [
    { label: "IT/소프트웨어", patterns: ["it", "소프트웨어", "플랫폼", "앱", "웹", "saas"] },
    { label: "AI/데이터", patterns: ["ai", "인공지능", "데이터", "머신러닝", "자동화"] },
    { label: "정보보안", patterns: ["보안", "보호", "인증", "privacy", "security"] },
    { label: "교육", patterns: ["교육", "학습", "학교", "대학", "학생", "강의"] },
    { label: "금융", patterns: ["금융", "핀테크", "투자", "자산", "보험", "은행"] },
    { label: "제조", patterns: ["제조", "생산", "공장", "부품", "설비"] },
    { label: "모빌리티", patterns: ["자동차", "모빌리티", "자율주행", "운송", "물류"] },
    { label: "커머스/유통", patterns: ["커머스", "유통", "리테일", "쇼핑", "판매"] },
    { label: "헬스케어", patterns: ["헬스", "의료", "병원", "바이오", "건강"] },
    { label: "콘텐츠/미디어", patterns: ["콘텐츠", "미디어", "게임", "엔터", "광고"] },
  ],
  businessModel: [
    { label: "B2B 서비스", patterns: ["b2b", "기업", "고객사", "솔루션", "납품"] },
    { label: "B2C 서비스", patterns: ["b2c", "소비자", "개인", "회원", "사용자"] },
    { label: "플랫폼 운영", patterns: ["플랫폼", "마켓", "중개", "매칭"] },
    { label: "소프트웨어 개발", patterns: ["개발", "소프트웨어", "시스템", "앱", "웹"] },
    { label: "데이터 서비스", patterns: ["데이터", "분석", "리포트", "대시보드"] },
    { label: "교육 서비스", patterns: ["교육", "강의", "학습", "훈련"] },
    { label: "제조/공급", patterns: ["제조", "생산", "공급", "부품"] },
    { label: "컨설팅/운영 대행", patterns: ["컨설팅", "대행", "운영", "관리"] },
  ],
  customers: [
    { label: "기업 고객", patterns: ["기업", "고객사", "b2b", "법인"] },
    { label: "일반 소비자", patterns: ["소비자", "개인", "회원", "사용자"] },
    { label: "개발자/IT 인력", patterns: ["개발자", "엔지니어", "프로그래머", "it 인력"] },
    { label: "학생/교육기관", patterns: ["학생", "학교", "대학", "교육기관"] },
    { label: "공공기관", patterns: ["공공", "정부", "지자체", "기관"] },
    { label: "금융기관", patterns: ["은행", "증권", "보험", "금융기관"] },
  ],
  sensitiveIssues: [
    { label: "개인정보 보호", patterns: ["개인정보", "프라이버시", "privacy", "회원정보"] },
    { label: "정보보안", patterns: ["보안", "해킹", "침해", "인증"] },
    { label: "저작권/콘텐츠 권리", patterns: ["저작권", "콘텐츠", "라이선스", "권리"] },
    { label: "규제 준수", patterns: ["규제", "컴플라이언스", "법률", "준수"] },
    { label: "채용 공정성", patterns: ["채용", "면접", "평판", "연봉"] },
  ],
  businessRisks: [
    { label: "시장 경쟁 심화", patterns: ["경쟁", "시장", "대체", "후발"] },
    { label: "기술 변화 리스크", patterns: ["기술", "변화", "ai", "자동화"] },
    { label: "보안 사고 리스크", patterns: ["보안", "해킹", "유출", "장애"] },
    { label: "규제/컴플라이언스 리스크", patterns: ["규제", "법률", "컴플라이언스"] },
    { label: "인재 확보 리스크", patterns: ["인재", "채용", "개발자", "이직"] },
  ],
  opportunities: [
    { label: "신규 서비스 확대", patterns: ["신규", "확대", "출시", "런칭"] },
    { label: "AI/자동화 활용", patterns: ["ai", "인공지능", "자동화", "효율"] },
    { label: "데이터 기반 성장", patterns: ["데이터", "분석", "개인화", "추천"] },
    { label: "파트너십 확대", patterns: ["파트너", "제휴", "협력", "고객사"] },
    { label: "글로벌 진출", patterns: ["글로벌", "해외", "수출", "국제"] },
  ],
};

const LABEL_TO_CODE = new Map<string, string>([
  ["IT/소프트웨어", "IT_SOFTWARE"],
  ["AI/데이터", "AI_DATA"],
  ["정보보안", "SECURITY"],
  ["교육", "EDUCATION"],
  ["금융", "FINANCE"],
  ["제조", "MANUFACTURING"],
  ["모빌리티", "MOBILITY"],
  ["커머스/유통", "COMMERCE_RETAIL"],
  ["헬스케어", "HEALTHCARE"],
  ["콘텐츠/미디어", "CONTENT_MEDIA"],
  ["건설/인프라", "CONSTRUCTION_INFRA"],
  ["에너지/원자재", "ENERGY_MATERIALS"],
  ["일반 기업", "GENERAL_COMPANY"],
  ["B2B 서비스", "B2B_SERVICE"],
  ["B2C 서비스", "B2C_SERVICE"],
  ["플랫폼 운영", "PLATFORM_OPERATION"],
  ["소프트웨어 개발", "SOFTWARE_DEVELOPMENT"],
  ["데이터 서비스", "DATA_SERVICE"],
  ["교육 서비스", "EDUCATION_SERVICE"],
  ["제조/공급", "MANUFACTURING_SUPPLY"],
  ["컨설팅/운영 대행", "CONSULTING_OPERATION"],
  ["커머스/판매", "COMMERCE_SALES"],
  ["기업 고객", "ENTERPRISE_CUSTOMER"],
  ["일반 소비자", "GENERAL_CONSUMER"],
  ["개발자/IT 인력", "DEVELOPER_IT_WORKER"],
  ["학생/교육기관", "STUDENT_EDUCATION"],
  ["공공기관", "PUBLIC_SECTOR"],
  ["금융기관", "FINANCIAL_INSTITUTION"],
  ["광고주", "ADVERTISER"],
  ["투자자/주주", "INVESTOR_SHAREHOLDER"],
  ["개인정보 보호", "PRIVACY"],
  ["저작권/콘텐츠 권리", "COPYRIGHT_CONTENT_RIGHTS"],
  ["규제 준수", "REGULATORY_COMPLIANCE"],
  ["채용 공정성", "HIRING_FAIRNESS"],
  ["AI 경쟁", "AI_COMPETITION"],
  ["시장 경쟁 심화", "MARKET_COMPETITION"],
  ["기술 변화 리스크", "TECH_CHANGE"],
  ["보안 사고 리스크", "SECURITY_ACCIDENT"],
  ["규제/컴플라이언스 리스크", "REGULATORY_COMPLIANCE_RISK"],
  ["인재 확보 리스크", "TALENT_ACQUISITION"],
  ["공급망 리스크", "SUPPLY_CHAIN"],
  ["환율/원자재 리스크", "FX_RAW_MATERIAL"],
  ["신규 서비스 확대", "NEW_SERVICE_EXPANSION"],
  ["AI/자동화 활용", "AI_AUTOMATION"],
  ["데이터 기반 성장", "DATA_DRIVEN_GROWTH"],
  ["파트너십 확대", "PARTNERSHIP_EXPANSION"],
  ["글로벌 진출", "GLOBAL_EXPANSION"],
  ["비용 효율화", "COST_EFFICIENCY"],
]);

const CODE_TO_LABEL = new Map<string, string>(
  Array.from(LABEL_TO_CODE.entries()).map(([label, code]) => [code, label]),
);
CODE_TO_LABEL.set("SECURITY_INCIDENT", "정보보안");

function includesAny(text: string, patterns: string[]) {
  return patterns.some((pattern) => text.includes(pattern.toLowerCase()));
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function hasCompanyKeywords(context: CompanyExtractedContext | null | undefined) {
  if (!context) return false;
  return Object.values(context).some((values) => values.length > 0);
}

export function normalizeCompanyKeywordLabel(value: string) {
  const normalized = value.trim();
  return CODE_TO_LABEL.get(normalized.toUpperCase()) ?? normalized;
}

function normalizeKeywordValues(values: string[]) {
  return unique(values.map(normalizeCompanyKeywordLabel));
}

export function normalizeCompanyExtractedContext(
  context: CompanyExtractedContext | null | undefined,
): CompanyExtractedContext {
  const safeContext = context ?? EMPTY_CONTEXT;
  return {
    industries: normalizeKeywordValues(safeContext.industries),
    businessModel: normalizeKeywordValues(safeContext.businessModel),
    customers: normalizeKeywordValues(safeContext.customers),
    sensitiveIssues: normalizeKeywordValues(safeContext.sensitiveIssues),
    businessRisks: normalizeKeywordValues(safeContext.businessRisks),
    opportunities: normalizeKeywordValues(safeContext.opportunities),
  };
}

export function mapCompanyFeatureTextToKeywords(text: string): CompanyExtractedContext {
  const normalized = text.toLowerCase();
  if (!normalized.trim()) {
    return EMPTY_CONTEXT;
  }

  const mapped = Object.fromEntries(
    Object.entries(RULES).map(([key, rules]) => [
      key,
      unique(
        rules
          .filter((rule) => includesAny(normalized, rule.patterns))
          .map((rule) => rule.label),
      ),
    ]),
  ) as CompanyExtractedContext;

  return {
    industries: mapped.industries.length ? mapped.industries : ["일반 기업"],
    businessModel: mapped.businessModel,
    customers: mapped.customers.length ? mapped.customers : ["기업 고객"],
    sensitiveIssues: mapped.sensitiveIssues,
    businessRisks: mapped.businessRisks.length
      ? mapped.businessRisks
      : ["시장 경쟁 심화"],
    opportunities: mapped.opportunities.length
      ? mapped.opportunities
      : ["신규 서비스 확대"],
  };
}

function toSelection(value: string) {
  const label = normalizeCompanyKeywordLabel(value);
  return {
    code: LABEL_TO_CODE.get(label) ?? label,
    label,
  };
}

export function toCompanyKeywordSelections(
  context: CompanyExtractedContext | null | undefined,
): CompanyKeywordSelections {
  const safeContext = normalizeCompanyExtractedContext(context);
  return {
    industries: safeContext.industries.map(toSelection),
    businessModels: safeContext.businessModel.map(toSelection),
    customers: safeContext.customers.map(toSelection),
    sensitiveIssues: safeContext.sensitiveIssues.map(toSelection),
    risks: safeContext.businessRisks.map(toSelection),
    opportunities: safeContext.opportunities.map(toSelection),
  };
}
