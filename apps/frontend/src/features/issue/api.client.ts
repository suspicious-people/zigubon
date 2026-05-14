import { requestBackend, requestBff } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueFeedQuery,
  IssueSummaryGenerationApiResponse,
  IssueDetail,
  PersonalizedIssueSummaryApiResponse,
  PipelineRunTimelineApiResponse,
  PipelineRunTimelineQuery,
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

export function getPipelineRunTimelineFromApi(
  query?: PipelineRunTimelineQuery,
) {
  return requestBackend<PipelineRunTimelineApiResponse>(
    "/api/v1/pipeline-runs/timeline",
    {
      query: {
        from: query?.from,
        to: query?.to,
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

export function fetchIssueSummaryGeneration(issueId: string) {
  return requestBff<IssueSummaryGenerationApiResponse>(
    `/issues/${issueId}/summary/generate`,
    {
      method: "POST",
    },
  );
}
