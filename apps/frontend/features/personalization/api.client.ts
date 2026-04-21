import { requestBackend } from "@/lib/api-client";

import { PersonalizationProfile } from "@/features/personalization/types";

export function getProfileFromApi() {
  return requestBackend<PersonalizationProfile>("/api/personalization");
}

export function updateProfileFromApi(payload: PersonalizationProfile) {
  return requestBackend<PersonalizationProfile>("/api/personalization", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
