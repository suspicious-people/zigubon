import { requestBff } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueOverviewApiResponse,
  CountryIssueFeedQuery,
  PipelineRunTimelineApiResponse,
  PipelineRunTimelineQuery,
} from "@/features/issue/types";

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

export function getCountryIssueOverviewFromServer(
  query?: CountryIssueFeedQuery,
) {
  return requestBff<CountryIssueOverviewApiResponse>(
    "/countries/issues/overview",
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
