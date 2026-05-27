import { requestBackend, requestBff } from "@/lib/api-client";

import {
  CountryIssueFeedApiResponse,
  CountryIssueOverviewApiResponse,
  CountryIssueFeedQuery,
  IssueDetailEnsureApiResponse,
  IssueDetailEnsureRequest,
  IssueRelatedCountriesApiResponse,
  IssueSummaryGenerationApiResponse,
  PersonalizedIssueSummaryApiResponse,
  PipelineRunTimelineApiResponse,
  PipelineRunTimelineQuery,
} from "@/features/issue/types";

export function getCountryIssueFeedFromApi(
  countryCode: string,
  query?: CountryIssueFeedQuery,
) {
  return requestBackend<CountryIssueFeedApiResponse>(
    `/api/countries/${countryCode}/issues`,
    {
      query: {
        pipelineRunId: query?.pipelineRunId,
        asOf: query?.asOf,
      },
    },
  );
}

export function getCountryIssueOverviewFromApi(query?: CountryIssueFeedQuery) {
  return requestBackend<CountryIssueOverviewApiResponse>(
    "/api/countries/issues/overview",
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
    "/api/pipeline-runs/timeline",
    {
      query: {
        from: query?.from,
        to: query?.to,
      },
    },
  );
}

export function fetchPersonalizedIssueSummary(
  issueId: string,
  personaId?: string | null,
) {
  return requestBff<PersonalizedIssueSummaryApiResponse>(
    `/issues/${issueId}/personalized-summary/generate`,
    {
      method: "POST",
      query: {
        personaId,
      },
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

export function fetchIssueDetailEnsure(
  issueId: string,
  body?: IssueDetailEnsureRequest,
) {
  return requestBff<IssueDetailEnsureApiResponse>(
    `/issues/${issueId}/detail/ensure`,
    {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    },
  );
}

export function fetchIssueRelatedCountries(
  issueId: string,
  countryCode?: string | null,
) {
  return requestBff<IssueRelatedCountriesApiResponse>(
    `/issues/${issueId}/related-countries/generate`,
    {
      method: "POST",
      query: {
        countryCode,
      },
    },
  );
}
