import { requestBackend, requestBff } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueFeedQuery,
  IssueDetail,
  PersonalizedIssueSummaryApiResponse,
} from "@/features/issue/types";

export function getIssueDetailFromApi(issueId: string) {
  return requestBackend<IssueDetail>(`/api/issues/${issueId}`);
}

export function getCountryIssueFeedFromApi(
  countryCode: string,
  query?: CountryIssueFeedQuery,
) {
  return requestBackend<CountryIssueFeedApiResponse>(
    `/api/v1/countries/${countryCode}/issues`,
    {
      query: {
        pipelineRunId: query?.pipelineRunId,
        asOf: query?.asOf,
      },
    },
  );
}

export function fetchPersonalizedIssueSummary(issueId: string) {
  return requestBff<PersonalizedIssueSummaryApiResponse>(
    `/issues/${issueId}/personalized-summary/generate`,
    {
      method: "POST",
    },
  );
}
