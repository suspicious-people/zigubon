import {
  getCountryIssueFeedFromApi,
  getCountryIssueOverviewFromApi,
  getPipelineRunTimelineFromApi,
} from "@/features/issue/api.client";
import {
  getCountryIssueFeedFromServer,
  getCountryIssueOverviewFromServer,
  getPipelineRunTimelineFromServer,
} from "@/features/issue/api.server";
import type {
  CountryIssueFeed,
  CountryIssueFeedQuery,
  CountryIssueOverview,
  PipelineRunTimeline,
  PipelineRunTimelineQuery,
} from "@/features/issue/types";
import { USE_BFF_PROXY } from "@/lib/constants";

type CountryIssueFeedRequestOptions = {
  dedupe?: boolean;
};

const inFlightCountryIssueFeedByKey = new Map<
  string,
  Promise<CountryIssueFeed>
>();
const inFlightCountryIssueOverviewByKey = new Map<
  string,
  Promise<CountryIssueOverview[]>
>();

function buildCountryIssueFeedRequestKey(
  countryCode: string,
  query?: CountryIssueFeedQuery,
) {
  const normalizedCountryCode = countryCode.trim().toUpperCase();
  const pipelineRunId =
    query?.pipelineRunId === null || query?.pipelineRunId === undefined
      ? ""
      : String(query.pipelineRunId).trim();
  const asOf = query?.asOf?.trim() ?? "";

  return `${normalizedCountryCode}:run=${pipelineRunId}:asOf=${asOf}`;
}

export async function getCountryIssueFeed(
  countryCode: string,
  query?: CountryIssueFeedQuery,
  options: CountryIssueFeedRequestOptions = {},
): Promise<CountryIssueFeed> {
  const requestKey = buildCountryIssueFeedRequestKey(countryCode, query);
  const shouldDedupe = options.dedupe !== false;
  const inFlightRequest = inFlightCountryIssueFeedByKey.get(requestKey);

  if (shouldDedupe && inFlightRequest) {
    return inFlightRequest;
  }

  const request = (async () => {
    const response = USE_BFF_PROXY
      ? await getCountryIssueFeedFromServer(countryCode, query)
      : await getCountryIssueFeedFromApi(countryCode, query);

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message ?? "국가별 이슈 피드를 불러오지 못했습니다.",
      );
    }

    return response.data;
  })();

  if (shouldDedupe) {
    inFlightCountryIssueFeedByKey.set(requestKey, request);
    void request.then(
      () => {
        inFlightCountryIssueFeedByKey.delete(requestKey);
      },
      () => {
        inFlightCountryIssueFeedByKey.delete(requestKey);
      },
    );
  }

  return request;
}

export async function getCountryIssueOverview(
  query?: CountryIssueFeedQuery,
  options: CountryIssueFeedRequestOptions = {},
): Promise<CountryIssueOverview[]> {
  const requestKey = buildCountryIssueFeedRequestKey("__overview__", query);
  const shouldDedupe = options.dedupe !== false;
  const inFlightRequest = inFlightCountryIssueOverviewByKey.get(requestKey);

  if (shouldDedupe && inFlightRequest) {
    return inFlightRequest;
  }

  const request = (async () => {
    const response = USE_BFF_PROXY
      ? await getCountryIssueOverviewFromServer(query)
      : await getCountryIssueOverviewFromApi(query);

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message ??
          "국가별 이슈 개요를 불러오지 못했습니다.",
      );
    }

    return response.data;
  })();

  if (shouldDedupe) {
    inFlightCountryIssueOverviewByKey.set(requestKey, request);
    void request.then(
      () => {
        inFlightCountryIssueOverviewByKey.delete(requestKey);
      },
      () => {
        inFlightCountryIssueOverviewByKey.delete(requestKey);
      },
    );
  }

  return request;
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
