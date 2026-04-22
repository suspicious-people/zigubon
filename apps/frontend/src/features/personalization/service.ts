import {
  getProfileFromApi,
  updateProfileFromApi,
} from "@/features/personalization/api.client";
import {
  getProfileFromServer,
  updateProfileFromServer,
} from "@/features/personalization/api.server";
import { PersonalizationProfile } from "@/features/personalization/types";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getProfile() {
  return USE_BFF_PROXY ? getProfileFromServer() : getProfileFromApi();
}

export function updateProfile(payload: PersonalizationProfile) {
  return USE_BFF_PROXY
    ? updateProfileFromServer(payload)
    : updateProfileFromApi(payload);
}
