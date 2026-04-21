import { requestBff } from "@/lib/api-client";

import { PersonalizationProfile } from "@/features/personalization/types";

export function getProfileFromBff() {
  return requestBff<PersonalizationProfile>("/personalization");
}

export function updateProfileFromBff(payload: PersonalizationProfile) {
  return requestBff<PersonalizationProfile>("/personalization", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
