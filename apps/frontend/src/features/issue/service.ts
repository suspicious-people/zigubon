import {
  getCountryIssueFeedFromApi,
  getIssueDetailFromApi,
  getPipelineRunTimelineFromApi,
} from "@/features/issue/api.client";
import {
  getCountryIssueFeedFromServer,
  getIssueDetailFromServer,
  getPipelineRunTimelineFromServer,
} from "@/features/issue/api.server";
import type {
  CountryIssueFeed,
  CountryIssueFeedQuery,
  PipelineRunTimeline,
  PipelineRunTimelineQuery,
} from "@/features/issue/types";
import { USE_BFF_PROXY } from "@/lib/constants";

export function getIssueDetail(issueId: string) {
  return USE_BFF_PROXY
    ? getIssueDetailFromServer(issueId)
    : getIssueDetailFromApi(issueId);
}

export async function getCountryIssueFeed(
  countryCode: string,
  query?: CountryIssueFeedQuery,
): Promise<CountryIssueFeed> {
  const response = USE_BFF_PROXY
    ? await getCountryIssueFeedFromServer(countryCode, query)
    : await getCountryIssueFeedFromApi(countryCode, query);

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "국가별 이슈 피드를 불러오지 못했습니다.",
    );
  }

  return response.data;
}

export async function getPipelineRunTimeline(
  query?: PipelineRunTimelineQuery,
): Promise<PipelineRunTimeline> {
  const response = USE_BFF_PROXY
    ? await getPipelineRunTimelineFromServer(query)
    : await getPipelineRunTimelineFromApi(query);

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "파이프라인 실행 목록을 불러오지 못했습니다.",
    );
  }

  return response.data;
}
