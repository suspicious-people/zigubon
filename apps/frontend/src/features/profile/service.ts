import {
  createPersonaFromApi,
  deletePersonaFromApi,
  getPersonasFromApi,
  getProfileFromApi,
  getOnboardingSettingsFromApi,
  setDefaultPersonaFromApi,
  unlinkSocialAccountFromApi,
  updatePersonaFromApi,
  updateOnboardingSettingsFromApi,
} from "@/features/profile/api.client";
import {
  createPersonaFromServer,
  deletePersonaFromServer,
  getPersonasFromServer,
  getProfileFromServer,
  getOnboardingSettingsFromServer,
  setDefaultPersonaFromServer,
  unlinkSocialAccountFromServer,
  updatePersonaFromServer,
  updateOnboardingSettingsFromServer,
} from "@/features/profile/api.server";
import { USE_BFF_PROXY } from "@/lib/constants";
import type {
  OnboardingSettings,
  PersonaCreateRequest,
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

export function getPersonas() {
  return USE_BFF_PROXY ? getPersonasFromServer() : getPersonasFromApi();
}

export function createPersona(payload: PersonaCreateRequest) {
  return USE_BFF_PROXY
    ? createPersonaFromServer(payload)
    : createPersonaFromApi(payload);
}

export function updatePersona(
  personaId: string,
  payload: PersonaCreateRequest,
) {
  return USE_BFF_PROXY
    ? updatePersonaFromServer(personaId, payload)
    : updatePersonaFromApi(personaId, payload);
}

export function deletePersona(personaId: string) {
  return USE_BFF_PROXY
    ? deletePersonaFromServer(personaId)
    : deletePersonaFromApi(personaId);
}

export function setDefaultPersona(personaId: string) {
  return USE_BFF_PROXY
    ? setDefaultPersonaFromServer(personaId)
    : setDefaultPersonaFromApi(personaId);
}
