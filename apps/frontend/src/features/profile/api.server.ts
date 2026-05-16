import { requestBff } from "@/lib/api-client";
import type {
  OnboardingSettings,
  PersonaCreateRequest,
  PersonaProfile,
  ProfileSummary,
  SocialProviderKey,
} from "@/features/profile/types";
import type { ApiResponse } from "@/types/api";

export async function getProfileFromServer(): Promise<ProfileSummary> {
  const response = await requestBff<
    ApiResponse<ProfileSummary["socialAccounts"]>
  >("/auth/me/social-accounts");

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "프로필 정보를 불러오지 못했습니다.",
    );
  }

  return { socialAccounts: response.data };
}

export async function unlinkSocialAccountFromServer(
  provider: SocialProviderKey,
): Promise<void> {
  const response = await requestBff<ApiResponse<void>>(
    `/auth/me/social-accounts/${provider}`,
    { method: "DELETE" },
  );

  if (!response.success) {
    throw new Error(
      response.error?.message ?? "소셜 연동 해제에 실패했습니다.",
    );
  }
}

export async function getOnboardingSettingsFromServer(): Promise<OnboardingSettings> {
  const response = await requestBff<ApiResponse<OnboardingSettings>>(
    "/auth/me/onboarding",
  );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "온보딩 정보를 불러오지 못했습니다.",
    );
  }

  return response.data;
}

export async function updateOnboardingSettingsFromServer(
  payload: OnboardingSettings,
): Promise<OnboardingSettings> {
  const response = await requestBff<ApiResponse<OnboardingSettings>>(
    "/auth/me/onboarding",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "온보딩 정보 저장에 실패했습니다.",
    );
  }

  return response.data;
}

export async function getPersonasFromServer(): Promise<PersonaProfile[]> {
  const response = await requestBff<ApiResponse<PersonaProfile[]>>("/personas");

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "페르소나 목록을 불러오지 못했습니다.",
    );
  }

  return response.data;
}

export async function createPersonaFromServer(
  payload: PersonaCreateRequest,
): Promise<PersonaProfile> {
  const response = await requestBff<ApiResponse<PersonaProfile>>("/personas", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "페르소나 프로필을 추가하지 못했습니다.",
    );
  }

  return response.data;
}

export async function updatePersonaFromServer(
  personaId: string,
  payload: PersonaCreateRequest,
): Promise<PersonaProfile> {
  const response = await requestBff<ApiResponse<PersonaProfile>>(
    `/personas/${personaId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "페르소나 프로필을 수정하지 못했습니다.",
    );
  }

  return response.data;
}

export async function deletePersonaFromServer(
  personaId: string,
): Promise<void> {
  const response = await requestBff<ApiResponse<void>>(
    `/personas/${personaId}`,
    { method: "DELETE" },
  );

  if (!response.success) {
    throw new Error(
      response.error?.message ?? "페르소나 프로필을 삭제하지 못했습니다.",
    );
  }
}

export async function setDefaultPersonaFromServer(
  personaId: string,
): Promise<PersonaProfile> {
  const response = await requestBff<ApiResponse<PersonaProfile>>(
    `/personas/${personaId}/default`,
    { method: "PATCH" },
  );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "현재 프로필을 변경하지 못했습니다.",
    );
  }

  return response.data;
}
