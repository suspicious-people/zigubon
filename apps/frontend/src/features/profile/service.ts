import {
  getProfileFromApi,
  getOnboardingSettingsFromApi,
  unlinkSocialAccountFromApi,
  updateOnboardingSettingsFromApi,
} from "@/features/profile/api.client";
import {
  getProfileFromServer,
  getOnboardingSettingsFromServer,
  unlinkSocialAccountFromServer,
  updateOnboardingSettingsFromServer,
} from "@/features/profile/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";
import type {
  OnboardingSettings,
  SocialProviderKey,
} from "@/features/profile/types";

export function getProfileSummary() {
  return USE_BFF_PROXY ? getProfileFromServer() : getProfileFromApi();
}

export function unlinkSocialAccount(provider: SocialProviderKey) {
  return USE_BFF_PROXY
    ? unlinkSocialAccountFromServer(provider)
    : unlinkSocialAccountFromApi(provider);
}

export function getOnboardingSettings() {
  return USE_BFF_PROXY
    ? getOnboardingSettingsFromServer()
    : getOnboardingSettingsFromApi();
}

export function updateOnboardingSettings(payload: OnboardingSettings) {
  return USE_BFF_PROXY
    ? updateOnboardingSettingsFromServer(payload)
    : updateOnboardingSettingsFromApi(payload);
}
