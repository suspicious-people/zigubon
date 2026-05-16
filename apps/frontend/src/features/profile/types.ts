export type SocialProviderKey = "google" | "kakao" | "naver";

export type SocialAccountStatus = {
  provider: SocialProviderKey;
  linked: boolean;
  providerNickname: string | null;
};

export type ProfileSummary = {
  socialAccounts: SocialAccountStatus[];
};

export type PersonaPerspectiveType = "PERSON" | "COMPANY";

export type PersonaProfile = {
  id: string;
  userId: string;
  name: string;
  perspectiveType: PersonaPerspectiveType;
  explanationLevel: "EASY" | "GENERAL";
  isDefault: boolean;
  isActive: boolean;
  personProfile: {
    ageGroup: string | null;
    careerStatus: string;
  } | null;
  companyProfile: {
    companyContext: string;
    contextHash: string | null;
    keywords: CompanyKeywords;
  } | null;
  jobCategories: {
    roles: SelectedOnboardingOption[];
    industries: SelectedOnboardingOption[];
  };
  interestTopics: SelectedOnboardingOption[];
  assetTopics: SelectedOnboardingOption[];
};

export type PersonaCreateRequest = {
  name: string;
  perspectiveType: PersonaPerspectiveType;
  explanationLevel: "EASY" | "GENERAL";
  personProfile?: {
    ageGroup?: string | null;
    careerStatus: string;
  } | null;
  companyProfile?: {
    companyContext: string;
    keywords?: CompanyKeywords;
  } | null;
  jobCategories: {
    roles: SelectedOnboardingOption[];
    industries: SelectedOnboardingOption[];
  } | null;
  interestTopics: SelectedOnboardingOption[];
  assetTopics: SelectedOnboardingOption[];
};

export type SelectedOnboardingOption = {
  code: string;
  label: string;
};

export type CompanyKeywords = {
  industries: SelectedOnboardingOption[];
  businessModels: SelectedOnboardingOption[];
  customers: SelectedOnboardingOption[];
  sensitiveIssues: SelectedOnboardingOption[];
  risks: SelectedOnboardingOption[];
  opportunities: SelectedOnboardingOption[];
};

export type OnboardingSettings = {
  userProfile: {
    careerStatus: string;
    explanationLevel: "EASY" | "GENERAL";
  } | null;
  jobCategories: {
    roles: SelectedOnboardingOption[];
    industries: SelectedOnboardingOption[];
  } | null;
  interestTopics: SelectedOnboardingOption[];
  assetTopics: SelectedOnboardingOption[];
  perspectiveType?: PersonaPerspectiveType | null;
  name?: string | null;
  companyProfile?: {
    companyContext: string;
    contextHash?: string | null;
    keywords?: CompanyKeywords;
  } | null;
};
