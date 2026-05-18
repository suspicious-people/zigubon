import { requestBff } from "@/lib/api-client";
import {
  mapPersonalizedIssuesFromApi,
  type PersonalizedIssue,
  type PersonalizedIssuePersona,
  type PersonalizedIssuesApiResponse,
  type PersonalizedIssuesBackendResponse,
} from "@/features/main/components/modals/personalized-issues/personalized-issues.types";

export type PersonalizedIssuesResult = {
  generatedAt: string;
  persona: PersonalizedIssuePersona | null;
  issues: PersonalizedIssue[];
};

export async function fetchPersonalizedIssueRecommendations(
  limit = 15,
  personaId?: string | null,
  signal?: AbortSignal,
): Promise<PersonalizedIssuesResult> {
  const response = await requestBff<PersonalizedIssuesBackendResponse>(
    "/issues/personalized-recommendations",
    {
      query: { limit, personaId },
      signal,
    },
  );

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "맞춤 이슈를 불러오지 못했습니다.",
    );
  }

  const data: PersonalizedIssuesApiResponse = response.data;
  return {
    generatedAt: data.generatedAt,
    persona: data.persona,
    issues: mapPersonalizedIssuesFromApi(data),
  };
}
