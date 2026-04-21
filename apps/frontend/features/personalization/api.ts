import {
  getProfileFromApi,
  updateProfileFromApi,
} from "@/features/personalization/api.client";
import {
  getProfileFromBff,
  updateProfileFromBff,
} from "@/features/personalization/api.bff";
import { PersonalizationProfile } from "@/features/personalization/types";

const USE_BFF = process.env.NEXT_PUBLIC_USE_BFF !== "false";

export function getProfile() {
  return USE_BFF ? getProfileFromBff() : getProfileFromApi();
}

export function updateProfile(payload: PersonalizationProfile) {
  return USE_BFF ? updateProfileFromBff(payload) : updateProfileFromApi(payload);
}
