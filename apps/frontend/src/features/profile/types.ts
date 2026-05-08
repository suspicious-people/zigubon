export type SocialProviderKey = "google" | "kakao" | "naver";

export type SocialAccountStatus = {
  provider: SocialProviderKey;
  linked: boolean;
  providerNickname: string | null;
};

export type ProfileSummary = {
  socialAccounts: SocialAccountStatus[];
};

export type SelectedOnboardingOption = {
  code: string;
  label: string;
};

export type OnboardingSettings = {
  userProfile: {
    careerStatus: string;
    explanationLevel: "EASY" | "GENERAL";
  };
  jobCategories: {
    roles: SelectedOnboardingOption[];
    industries: SelectedOnboardingOption[];
  };
  interestTopics: SelectedOnboardingOption[];
  assetTopics: SelectedOnboardingOption[];
};
