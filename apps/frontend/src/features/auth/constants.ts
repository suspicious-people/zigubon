export const SOCIAL_LINK_INTENT_STORAGE_KEY = "social_link_intent";

export type SocialLinkIntent = {
  sourceUserId: string;
  sourceProvider: "google" | "kakao" | "naver";
  sourceAccessToken: string;
  targetProvider: "google" | "kakao" | "naver";
};
