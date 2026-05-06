import { requestBackend } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueFeedQuery,
  IssueDetail,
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
