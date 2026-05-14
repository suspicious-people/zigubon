import { requestBff } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueFeedQuery,
  IssueDetail,
  PipelineRunTimelineApiResponse,
  PipelineRunTimelineQuery,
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

export function getPipelineRunTimelineFromServer(
  query?: PipelineRunTimelineQuery,
) {
  return requestBff<PipelineRunTimelineApiResponse>(
    "/pipeline-runs/timeline",
    {
      query: {
        from: query?.from,
        to: query?.to,
      },
    },
  );
}
