import { requestBackend } from "@/lib/api-client";
import type { ProfileSummary } from "@/features/profile/types";

export function getProfileFromApi() {
  return requestBackend<ProfileSummary>("/api/profile/me");
}
