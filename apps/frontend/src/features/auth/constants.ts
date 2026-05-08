export const SOCIAL_LINK_INTENT_STORAGE_KEY = "social_link_intent";
export const SOCIAL_LINK_CONFIRM_STORAGE_KEY = "social_link_confirm";

export type SocialLinkIntent = {
  sourceUserId: string;
  sourceProvider: "google" | "kakao" | "naver";
  targetProvider: "google" | "kakao" | "naver";
};

export type SocialLinkConfirmState = SocialLinkIntent & {
  targetUserId: string;
  linkError?: "target_not_existing";
};
