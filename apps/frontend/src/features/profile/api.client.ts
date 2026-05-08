import { requestBackend } from "@/lib/api-client";
import type {
  OnboardingSettings,
  ProfileSummary,
  SocialProviderKey,
} from "@/features/profile/types";
import type { ApiResponse } from "@/types/api";

export async function getProfileFromApi(): Promise<ProfileSummary> {
  const response = await requestBackend<
    ApiResponse<ProfileSummary["socialAccounts"]>
  >("/api/auth/me/social-accounts");

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "프로필 정보를 불러오지 못했습니다.",
    );
  }

  return { socialAccounts: response.data };
}

export async function unlinkSocialAccountFromApi(
  provider: SocialProviderKey,
): Promise<void> {
  const response = await requestBackend<ApiResponse<void>>(
    `/api/auth/me/social-accounts/${provider}`,
    { method: "DELETE" },
  );

  if (!response.success) {
    throw new Error(
      response.error?.message ?? "소셜 연동 해제에 실패했습니다.",
    );
  }
}

export async function getOnboardingSettingsFromApi(): Promise<OnboardingSettings> {
  const response = await requestBackend<ApiResponse<OnboardingSettings>>(
    "/api/auth/me/onboarding",
  );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "온보딩 정보를 불러오지 못했습니다.",
    );
  }

  return response.data;
}

export async function updateOnboardingSettingsFromApi(
  payload: OnboardingSettings,
): Promise<OnboardingSettings> {
  const response = await requestBackend<ApiResponse<OnboardingSettings>>(
    "/api/auth/me/onboarding",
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
