import { requestBff } from "@/lib/api-client";
import type { ProfileSummary } from "@/features/profile/types";

export function getProfileFromServer() {
  return requestBff<ProfileSummary>("/profile/me");
}
