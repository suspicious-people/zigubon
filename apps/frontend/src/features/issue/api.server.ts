import { requestBff } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueFeedQuery,
  IssueDetail,
} from "@/features/issue/types";

export function getIssueDetailFromServer(issueId: string) {
  return requestBff<IssueDetail>(`/issue/${issueId}`);
}

export function getCountryIssueFeedFromServer(
  countryCode: string,
  query?: CountryIssueFeedQuery,
) {
  return requestBff<CountryIssueFeedApiResponse>(
    `/country/${countryCode}/issues`,
    {
      query: {
        pipelineRunId: query?.pipelineRunId,
        asOf: query?.asOf,
      },
    },
  );
}
