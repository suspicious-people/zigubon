import { requestBff } from "@/lib/api-client";

import { PersonalizationProfile } from "@/features/personalization/types";

export function getProfileFromServer() {
  return requestBff<PersonalizationProfile>("/personalization");
}

export function updateProfileFromServer(payload: PersonalizationProfile) {
  return requestBff<PersonalizationProfile>("/personalization", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
