import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getActiveCountries } from "@/features/country/service";
import type { ActiveCountry } from "@/features/country/types";
import { ISSUE_ENABLED_COUNTRY_CODES } from "@/features/main/components/globe/lib/globe.constants";
import { getPolygonCenter } from "@/features/main/components/globe/lib/globe.helpers";
import type {
  CountryFeature,
  CountryIssueData,
  CountryIssueFeedStatus,
  IssueData,
  IssueSummaryGenerationState,
  LabelData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import { mapCountryIssueFeedToCountryIssueData } from "@/features/main/components/globe/lib/globeVisualization.issues";
import {
  getIssueRelationContext,
  getRelatedCountryCandidates,
  type RelatedCountryInfo,
} from "@/features/main/components/globe/lib/globeVisualization.shared";
import { fetchIssueSummaryGeneration } from "@/features/issue/api.client";
import { getCountryIssueFeed } from "@/features/issue/service";
import { useIssueStore } from "@/store/issue-store";
import { useUiStore } from "@/store/ui-store";

type UseGlobeIssueModelParams = {
  countries: CountryFeature[];
  labelData: LabelData[];
  viewCenter: { lat: number; lng: number };
  selectedCountry: CountryFeature | null;
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  getLocalizedCountryName: (country: CountryFeature) => string;
};

type CountryIssueRequestOptions = {
  force?: boolean;
  pipelineRunId?: string | number | null;
};

const COUNTRY_ISSUE_CACHE_TTL_MS = 10 * 60 * 1000;
const ANALYZING_PLACEHOLDER_TITLE = "이슈 분석 중";
const PENDING_SUMMARY_TEXT = "요약 정보가 아직 준비되지 않았습니다.";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasPlaceholderIssueTitle(countryIssueData: CountryIssueData) {
  return countryIssueData.issues.some(
    (issue) => issue.title.trim() === ANALYZING_PLACEHOLDER_TITLE,
  );
}

function hasPendingSummaryText(countryIssueData: CountryIssueData) {
  return countryIssueData.issues.some(
    (issue) =>
      issue.summary.trim() === PENDING_SUMMARY_TEXT ||
      issue.subIssues.some(
        (subIssue) =>
          subIssue.summary?.trim() === PENDING_SUMMARY_TEXT ||
          subIssue.detail?.trim() === PENDING_SUMMARY_TEXT,
      ),
  );
}

function getCountryIssueCacheTtl(countryIssueData: CountryIssueData) {
  if (
    countryIssueData.issueFeedStatus?.kind === "ready" &&
    countryIssueData.issues.length > 0 &&
    !hasPlaceholderIssueTitle(countryIssueData) &&
    !hasPendingSummaryText(countryIssueData)
  ) {
    return COUNTRY_ISSUE_CACHE_TTL_MS;
  }

  return 0;
}

function isUuid(value: string | null | undefined) {
  return Boolean(value && UUID_PATTERN.test(value));
}

type SummaryGenerationTarget = Pick<
  IssueData | SubIssueData,
  "background" | "summary" | "summaryArticles" | "summaryStatus"
>;

function hasReadyStoredSummary(
  target: SummaryGenerationTarget,
  requiresBackground: boolean,
) {
  if (target.summaryStatus) {
    return (
      target.summaryStatus.status === "READY" &&
      (!requiresBackground || Boolean(target.background?.trim()))
    );
  }

  const summary = target.summary?.trim() ?? "";
  return (
    summary !== "" &&
    summary !== PENDING_SUMMARY_TEXT &&
    (!requiresBackground || Boolean(target.background?.trim())) &&
    Boolean(target.summaryArticles?.length)
  );
}

function shouldRequestIssueSummaryGeneration(
  target: SummaryGenerationTarget,
  requiresBackground: boolean,
) {
  if (hasReadyStoredSummary(target, requiresBackground)) {
    return false;
  }

  const summaryStatus = target.summaryStatus;
  if (!summaryStatus) {
    return true;
  }

  if (summaryStatus.status === "UNSUPPORTED") {
    return false;
  }

  if (
    summaryStatus.status === "PROCESSING" ||
    summaryStatus.status === "FAILED" ||
    summaryStatus.status === "SKIPPED"
  ) {
    return false;
  }

  if (summaryStatus.sourceArticleCount <= 0) {
    return false;
  }

  if (
    summaryStatus.failureReason === "ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND"
  ) {
    return false;
  }

  return summaryStatus.status === "PENDING";
}

function parseApiError(error: unknown): { code?: string; message?: string } {
  if (!(error instanceof Error)) {
    return {};
  }

  try {
    const parsed = JSON.parse(error.message) as {
      error?: { code?: string; message?: string };
    };
    return parsed.error ?? {};
  } catch {
    return { message: error.message };
  }
}

function createUnavailableCountryIssueData(
  issueFeedStatus: CountryIssueFeedStatus,
): CountryIssueData {
  return {
    countryOverview: issueFeedStatus.message,
    issues: [],
    pipelineRun: null,
    issueFeedStatus,
  };
}

function resolveSelectedIssue(
  countryIssueData: CountryIssueData,
  selectedIssueId: string | null,
) {
  if (!selectedIssueId) return countryIssueData.issues[0] ?? null;

  return (
    countryIssueData.issues.find((issue) => issue.id === selectedIssueId) ??
    null
  );
}

export function useGlobeIssueModel({
  countries,
  labelData,
  viewCenter,
  selectedCountry,
  selectedIssueId,
  selectedSubIssueId,
  getLocalizedCountryName,
}: UseGlobeIssueModelParams) {
  const [activeCountries, setActiveCountries] = useState<
    ActiveCountry[] | null
  >(null);
  const [activeCountryCatalogFailed, setActiveCountryCatalogFailed] =
    useState(false);
  const isMountedRef = useRef(true);
  const requestedCountryCodeSetRef = useRef(new Set<string>());
  const requestedSummaryIssueIdSetRef = useRef(new Set<string>());
  const [
    issueSummaryGenerationStateByIssueId,
    setIssueSummaryGenerationStateByIssueId,
  ] = useState<Record<string, IssueSummaryGenerationState>>({});
  const apiCountryIssueByIso = useIssueStore(
    (state) => state.countryIssueByIso,
  );
  const selectedCountryIso = selectedCountry?.properties.ISO_A3 ?? null;
  const selectedDateTimeIso = useUiStore((state) => state.selectedDateTimeIso);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    getActiveCountries()
      .then((countries) => {
        if (cancelled || !isMountedRef.current) return;
        setActiveCountries(countries);
        setActiveCountryCatalogFailed(false);
      })
      .catch(() => {
        if (cancelled || !isMountedRef.current) return;
        setActiveCountries(null);
        setActiveCountryCatalogFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const requestCountryIssueFeed = useCallback(
    (countryCode: string, options?: CountryIssueRequestOptions) => {
      const normalizedCountryCode = countryCode.toUpperCase();
      const normalizedPipelineRunId =
        options?.pipelineRunId === null || options?.pipelineRunId === undefined
          ? null
          : String(options.pipelineRunId).trim() || null;
      const {
        countryIssueByIso,
        countryIssueFetchedAtByIso,
        countryIssueQueryKeyByIso,
        countryIssueRequestStatusByIso,
        markCountryIssueError,
        markCountryIssueLoading,
        setCountryIssueData,
      } = useIssueStore.getState();
      const requestKey = `${normalizedCountryCode}:${
        normalizedPipelineRunId
          ? `run:${normalizedPipelineRunId}`
          : (selectedDateTimeIso ?? "latest")
      }`;
      const cachedCountryIssue = countryIssueByIso[normalizedCountryCode];
      const fetchedAt = countryIssueFetchedAtByIso[normalizedCountryCode] ?? 0;
      const cachedQueryKey = countryIssueQueryKeyByIso[normalizedCountryCode];
      const cacheTtl = cachedCountryIssue
        ? getCountryIssueCacheTtl(cachedCountryIssue)
        : COUNTRY_ISSUE_CACHE_TTL_MS;
      const isFreshCache =
        cachedCountryIssue &&
        cachedQueryKey === requestKey &&
        Date.now() - fetchedAt < cacheTtl;

      if (!options?.force && isFreshCache) {
        return;
      }

      if (requestedCountryCodeSetRef.current.has(requestKey)) {
        return;
      }

      if (
        !options?.force &&
        countryIssueRequestStatusByIso[normalizedCountryCode] === "loading"
      ) {
        return;
      }

      requestedCountryCodeSetRef.current.add(requestKey);
      markCountryIssueLoading(normalizedCountryCode);

      getCountryIssueFeed(
        normalizedCountryCode,
        normalizedPipelineRunId
          ? { pipelineRunId: normalizedPipelineRunId }
          : { asOf: selectedDateTimeIso },
      )
        .then((feed) => {
          setCountryIssueData(
            normalizedCountryCode,
            mapCountryIssueFeedToCountryIssueData(feed),
            "success",
            requestKey,
          );
        })
        .catch((error) => {
          const apiError = parseApiError(error);
          const isNotFound =
            apiError.code === "COUNTRY_NOT_FOUND" ||
            apiError.code === "HTTP-404" ||
            apiError.message?.includes("404");
          const issueFeedStatus: CountryIssueFeedStatus = isNotFound
            ? {
                kind: "not-found",
                code: apiError.code ?? "HTTP-404",
                message:
                  "백엔드 국가 테이블에 이 국가가 없어 이슈 API가 404를 반환했습니다.",
              }
            : {
                kind: "error",
                code: apiError.code,
                message:
                  apiError.message ??
                  "국가 이슈 API 호출 중 오류가 발생했습니다.",
              };

          if (
            useIssueStore.getState().countryIssueByIso[normalizedCountryCode]
          ) {
            markCountryIssueError(normalizedCountryCode);
            return;
          }

          setCountryIssueData(
            normalizedCountryCode,
            createUnavailableCountryIssueData(issueFeedStatus),
            "error",
            requestKey,
          );
        })
        .finally(() => {
          requestedCountryCodeSetRef.current.delete(requestKey);
        });
    },
    [selectedDateTimeIso],
  );

  const issuePrefetchCountryCodes = useMemo(() => {
    if (activeCountries !== null) {
      return activeCountries.map((country) => country.countryCode);
    }

    if (activeCountryCatalogFailed) {
      return [...ISSUE_ENABLED_COUNTRY_CODES];
    }

    return [];
  }, [activeCountries, activeCountryCatalogFailed]);

  useEffect(() => {
    for (const countryCode of issuePrefetchCountryCodes) {
      requestCountryIssueFeed(countryCode);
    }
  }, [issuePrefetchCountryCodes, requestCountryIssueFeed]);

  const labelCenterByIso = useMemo(() => {
    const centerMap = new Map<string, { lat: number; lng: number }>();
    for (const label of labelData) {
      centerMap.set(label.iso, { lat: label.lat, lng: label.lng });
    }
    return centerMap;
  }, [labelData]);

  const centerCountry = useMemo(() => {
    if (!countries.length) return null;
    const normalizeLngDiff = (diff: number) => {
      if (diff > 180) return diff - 360;
      if (diff < -180) return diff + 360;
      return diff;
    };

    let bestCountry: CountryFeature | null = null;
    let minDistanceScore = Number.POSITIVE_INFINITY;

    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      const center = labelCenterByIso.get(iso) ?? getPolygonCenter(country);
      const latDiff = center.lat - viewCenter.lat;
      const lngDiff = normalizeLngDiff(center.lng - viewCenter.lng);
      const distanceScore = latDiff * latDiff + lngDiff * lngDiff;

      if (distanceScore < minDistanceScore) {
        minDistanceScore = distanceScore;
        bestCountry = country;
      }
    }

    return bestCountry;
  }, [countries, labelCenterByIso, viewCenter]);

  useEffect(() => {
    if (!selectedCountryIso) return;
    requestCountryIssueFeed(selectedCountryIso);
  }, [requestCountryIssueFeed, selectedCountryIso]);

  const countryNameByIso = useMemo(() => {
    const nameMap = new Map<string, string>();
    for (const country of activeCountries ?? []) {
      nameMap.set(country.countryCode, country.name);
    }
    for (const country of countries) {
      const iso = country.properties.ISO_A3;
      if (!nameMap.has(iso)) {
        nameMap.set(iso, getLocalizedCountryName(country));
      }
    }
    return nameMap;
  }, [activeCountries, countries, getLocalizedCountryName]);

  const countryIssueByIso = useMemo(() => {
    const issueMap = new Map<string, CountryIssueData>();
    for (const [iso, apiCountryIssueData] of Object.entries(
      apiCountryIssueByIso,
    )) {
      issueMap.set(iso, apiCountryIssueData);
    }

    return issueMap;
  }, [apiCountryIssueByIso]);

  const countryTopIssueByIso = useMemo(() => {
    const topIssueMap = new Map<string, string>();
    for (const [iso, countryIssueData] of countryIssueByIso) {
      topIssueMap.set(
        iso,
        countryIssueData.issues[0]?.title ?? "이슈 정보 없음",
      );
    }
    return topIssueMap;
  }, [countryIssueByIso]);

  const selectedCountryIssue = useMemo(() => {
    if (!selectedCountry) return null;
    const iso = selectedCountry.properties.ISO_A3;
    return countryIssueByIso.get(iso) ?? null;
  }, [countryIssueByIso, selectedCountry]);

  const selectedIssue = useMemo<IssueData | null>(() => {
    if (!selectedCountryIssue) return null;
    return resolveSelectedIssue(selectedCountryIssue, selectedIssueId);
  }, [selectedCountryIssue, selectedIssueId]);

  const selectedSubIssue = useMemo<SubIssueData | null>(() => {
    if (!selectedIssue || !selectedSubIssueId) return null;
    return (
      selectedIssue.subIssues.find(
        (subIssue) => subIssue.id === selectedSubIssueId,
      ) ?? null
    );
  }, [selectedIssue, selectedSubIssueId]);

  useEffect(() => {
    const summaryTarget = selectedSubIssue ?? selectedIssue;
    const requiresBackground = !selectedSubIssue;

    if (
      !selectedCountryIso ||
      !summaryTarget ||
      !isUuid(summaryTarget.id) ||
      !shouldRequestIssueSummaryGeneration(summaryTarget, requiresBackground)
    ) {
      return;
    }

    const requestKey = `${selectedCountryIso}:${summaryTarget.id}:${selectedDateTimeIso ?? "latest"}`;
    if (requestedSummaryIssueIdSetRef.current.has(requestKey)) {
      return;
    }

    requestedSummaryIssueIdSetRef.current.add(requestKey);
    setIssueSummaryGenerationStateByIssueId((previousState) => ({
      ...previousState,
      [summaryTarget.id]: { status: "loading" },
    }));

    fetchIssueSummaryGeneration(summaryTarget.id)
      .then((response) => {
        if (!isMountedRef.current) return;
        if (!response.success) {
          setIssueSummaryGenerationStateByIssueId((previousState) => ({
            ...previousState,
            [summaryTarget.id]: {
              status: "failed",
              code: response.error?.code,
              message: response.error?.message,
            },
          }));
          return;
        }

        setIssueSummaryGenerationStateByIssueId((previousState) => ({
          ...previousState,
          [summaryTarget.id]: { status: "idle" },
        }));
        requestCountryIssueFeed(selectedCountryIso, { force: true });
      })
      .catch((error) => {
        if (!isMountedRef.current) return;
        const apiError = parseApiError(error);
        setIssueSummaryGenerationStateByIssueId((previousState) => ({
          ...previousState,
          [summaryTarget.id]: {
            status: "failed",
            code: apiError.code,
            message: apiError.message,
          },
        }));
      })
      .finally(() => {
        requestedSummaryIssueIdSetRef.current.delete(requestKey);
      });
  }, [
    requestCountryIssueFeed,
    selectedCountryIso,
    selectedDateTimeIso,
    selectedIssue,
    selectedSubIssue,
  ]);

  const relatedCountries = useMemo<RelatedCountryInfo[]>(() => {
    if (!selectedCountry || !selectedIssue || !selectedIssueId) return [];

    const selectedCountryCode = selectedCountry.properties.ISO_A3;
    const selectedCountryName = getLocalizedCountryName(selectedCountry);
    const relationSubject = selectedSubIssue
      ? `${selectedIssue.title} ${selectedSubIssue.title}`
      : selectedIssue.title;
    const availableCountryCodes = new Set(
      countries.map((country) => country.properties.ISO_A3),
    );

    return getRelatedCountryCandidates(relationSubject)
      .filter(
        (iso) => iso !== selectedCountryCode && availableCountryCodes.has(iso),
      )
      .slice(0, 4)
      .map((iso) => {
        const name = countryNameByIso.get(iso) ?? iso;
        const context = getIssueRelationContext(relationSubject);
        const subjectTitle = selectedSubIssue
          ? selectedSubIssue.title
          : selectedIssue.title;
        return {
          iso,
          name,
          description: `${name}은(는) ${selectedCountryName}의 "${subjectTitle}" 흐름과 연결되는 ${context} 관점에서 함께 관찰해야 하는 국가입니다.`,
        };
      });
  }, [
    countries,
    countryNameByIso,
    getLocalizedCountryName,
    selectedCountry,
    selectedIssue,
    selectedIssueId,
    selectedSubIssue,
  ]);

  const relatedCountryCodes = useMemo(
    () => new Set(relatedCountries.map((country) => country.iso)),
    [relatedCountries],
  );

  const panelIssueSummary = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return (
        selectedSubIssue.summary ||
        selectedSubIssue.detail ||
        `"${selectedIssue.title}" 이슈에서 "${selectedSubIssue.title}"의 핵심 흐름을 확인하고 있습니다.`
      );
    }
    return selectedIssue.summary;
  }, [selectedIssue, selectedSubIssue]);

  const panelBackgroundKnowledge = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return "";
    }
    return selectedIssue.background ?? "";
  }, [selectedIssue, selectedSubIssue]);

  const panelSummaryGenerationState =
    useMemo<IssueSummaryGenerationState>(() => {
      const summaryTargetId = selectedSubIssue?.id ?? selectedIssue?.id;
      if (!summaryTargetId) {
        return { status: "idle" };
      }
      return (
        issueSummaryGenerationStateByIssueId[summaryTargetId] ?? {
          status: "idle",
        }
      );
    }, [issueSummaryGenerationStateByIssueId, selectedIssue, selectedSubIssue]);

  const panelPersonalizedImpact = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return `개인 관심사에서는 "${selectedSubIssue.title}"이 소비 물가, 일자리 안정성, 투자 변동성에 직접 영향을 줄 수 있습니다. 본인의 관심 산업·자산·직무와 연결된 영향을 우선순위로 점검하는 것이 좋습니다.`;
    }
    return `"${selectedIssue.title}"은 개인에게 생활비, 커리어 기회, 자산 가격 변동으로 체감될 수 있습니다. 사용자의 관심사(산업/투자/소비 패턴)에 맞춰 영향 경로를 분리해 보면 의사결정이 쉬워집니다.`;
  }, [selectedIssue, selectedSubIssue]);

  return {
    centerCountry,
    countryIssueByIso,
    countryNameByIso,
    countryTopIssueByIso,
    labelCenterByIso,
    panelBackgroundKnowledge,
    panelIssueSummary,
    panelSummaryGenerationState,
    panelPersonalizedImpact,
    relatedCountries,
    relatedCountryCodes,
    requestCountryIssueFeed,
    selectedCountryIssue,
    selectedIssue,
    selectedSubIssue,
  };
}
