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
  RelatedCountryData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  mapCountryIssueFeedToCountryIssueData,
  mapCountryIssueOverviewToCountryIssueData,
} from "@/features/main/components/globe/lib/globeVisualization.issues";
import { type RelatedCountryInfo } from "@/features/main/components/globe/lib/globeVisualization.shared";
import {
  PENDING_SUMMARY_TEXT,
  shouldRequestIssueSummaryGeneration,
} from "@/features/main/components/globe/lib/issueSummaryGenerationPolicy";
import { isDisplayableSummaryStatus } from "@/features/main/components/globe/lib/summaryPresentation";
import {
  fetchIssueDetailEnsure,
  fetchIssueRelatedCountries,
} from "@/features/issue/api.client";
import type { RelatedCountryItem } from "@/features/issue/types";
import {
  getCountryIssueFeed,
  getCountryIssueOverview,
} from "@/features/issue/service";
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
  enableIssuePrefetch?: boolean;
};

type CountryIssueRequestOptions = {
  force?: boolean;
  pipelineRunId?: string | number | null;
};

const COUNTRY_ISSUE_CACHE_TTL_MS = 10 * 60 * 1000;
const SELECTED_ISSUE_SUMMARY_POLL_INTERVAL_MS = 2500;
const SELECTED_ISSUE_SUMMARY_POLL_MAX_ATTEMPTS = 12;
const ANALYZING_PLACEHOLDER_TITLE = "이슈 분석 중";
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
  if (countryIssueData.feedScope === "overview") {
    return 0;
  }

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

function normalizeSummaryStatus(value: string | null | undefined) {
  return value?.trim().toUpperCase() ?? "";
}

function isPendingSummaryStatus(value: string | null | undefined) {
  const status = normalizeSummaryStatus(value);
  return status === "PENDING" || status === "PROCESSING";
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

function findIssueSummaryStatus(
  countryIssueData: CountryIssueData,
  issueId: string,
) {
  for (const issue of countryIssueData.issues) {
    if (issue.id === issueId) {
      return issue.summaryStatus?.status ?? null;
    }

    const subIssue = issue.subIssues.find((item) => item.id === issueId);
    if (subIssue) {
      return subIssue.summaryStatus?.status ?? null;
    }
  }

  return null;
}

function hasStoredRelatedCountries(target: IssueData | SubIssueData) {
  return (target.relatedCountries?.length ?? 0) > 0;
}

export function resolveEffectiveSelectedIssueId(
  selectedIssueId: string | null,
  selectedIssue: IssueData | null,
) {
  return selectedIssueId ?? selectedIssue?.id ?? null;
}

function mapApiRelatedCountry(country: RelatedCountryData): RelatedCountryInfo {
  return {
    iso: country.countryCode,
    name: country.countryName,
    description: country.description?.trim() || null,
    role: country.role,
    score: country.score,
    evidenceArticleCount: country.evidenceArticleCount,
    sourceCount: country.sourceCount,
    evidenceType: country.evidenceType,
    articles: country.articles ?? [],
  };
}

function mapRelatedCountryItem(
  country: RelatedCountryItem,
): RelatedCountryData {
  return {
    countryCode: country.countryCode,
    countryName: country.countryName,
    role: country.role,
    score: country.score,
    evidenceArticleCount: country.evidenceArticleCount,
    sourceCount: country.sourceCount,
    evidenceType: country.evidenceType,
    description: country.description,
    articles: country.articles ?? [],
  };
}

export function getDisplayRelatedCountries({
  countries,
  selectedCountry,
  selectedCountryIso,
  selectedDateTimeIso,
  selectedIssue,
  selectedIssueId,
  selectedSubIssue,
  completedRelatedCountryKeys,
}: {
  countries: CountryFeature[];
  selectedCountry: CountryFeature | null;
  selectedCountryIso: string | null;
  selectedDateTimeIso: string | null | undefined;
  selectedIssue: IssueData | null;
  selectedIssueId: string | null;
  selectedSubIssue: SubIssueData | null;
  completedRelatedCountryKeys: ReadonlySet<string>;
}): RelatedCountryInfo[] {
  const effectiveSelectedIssueId = resolveEffectiveSelectedIssueId(
    selectedIssueId,
    selectedIssue,
  );
  if (!selectedCountry || !selectedIssue || !effectiveSelectedIssueId) {
    return [];
  }

  const relationTarget = selectedSubIssue ?? selectedIssue;
  const requestKey =
    selectedCountryIso && relationTarget
      ? `${selectedCountryIso}:${relationTarget.id}:${selectedDateTimeIso ?? "latest"}`
      : "";
  if (
    isUuid(relationTarget.id) &&
    !hasStoredRelatedCountries(relationTarget) &&
    !completedRelatedCountryKeys.has(requestKey)
  ) {
    return [];
  }

  const selectedCountryCode = selectedCountry.properties.ISO_A3;
  const apiRelatedCountries = selectedSubIssue
    ? (selectedSubIssue.relatedCountries ?? [])
    : (selectedIssue.relatedCountries ?? []);
  const availableCountryCodes = new Set(
    countries.map((country) => country.properties.ISO_A3),
  );

  if (apiRelatedCountries.length > 0) {
    return apiRelatedCountries
      .filter(
        (country) =>
          country.countryCode !== selectedCountryCode &&
          availableCountryCodes.has(country.countryCode),
      )
      .slice(0, 4)
      .map(mapApiRelatedCountry);
  }

  return [];
}

export function useGlobeIssueModel({
  countries,
  labelData,
  viewCenter,
  selectedCountry,
  selectedIssueId,
  selectedSubIssueId,
  getLocalizedCountryName,
  enableIssuePrefetch = true,
}: UseGlobeIssueModelParams) {
  const [activeCountries, setActiveCountries] = useState<
    ActiveCountry[] | null
  >(null);
  const [activeCountryCatalogFailed, setActiveCountryCatalogFailed] =
    useState(false);
  const isMountedRef = useRef(true);
  const requestedCountryCodeSetRef = useRef(new Set<string>());
  const latestCountryIssueRequestKeyByIsoRef = useRef(
    new Map<string, string>(),
  );
  const requestedDetailIssueIdSetRef = useRef(new Set<string>());
  const requestedRelatedCountryKeySetRef = useRef(new Set<string>());
  const completedRelatedCountriesKeySetRef = useRef(new Set<string>());
  const completedSummaryEnsureKeySetRef = useRef(new Set<string>());
  const [
    issueSummaryGenerationStateByIssueId,
    setIssueSummaryGenerationStateByIssueId,
  ] = useState<Record<string, IssueSummaryGenerationState>>({});
  const [
    relatedCountryGenerationStateByIssueId,
    setRelatedCountryGenerationStateByIssueId,
  ] = useState<Record<string, IssueSummaryGenerationState>>({});
  const apiCountryIssueByIso = useIssueStore(
    (state) => state.countryIssueByIso,
  );
  const selectedCountryIso = selectedCountry?.properties.ISO_A3 ?? null;
  const selectedDateTimeIso = useUiStore((state) => state.selectedDateTimeIso);
  const selectedPipelineRunId = useUiStore(
    (state) => state.selectedPipelineRunId,
  );

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enableIssuePrefetch) return;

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
  }, [enableIssuePrefetch]);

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
        countryIssueByQueryKey,
        countryIssueFetchedAtByQueryKey,
        markCountryIssueError,
        markCountryIssueLoading,
        setCountryIssueData,
      } = useIssueStore.getState();
      const effectivePipelineRunId =
        normalizedPipelineRunId ?? selectedPipelineRunId;
      const requestKey = `${normalizedCountryCode}:${
        effectivePipelineRunId
          ? `run:${effectivePipelineRunId}`
          : (selectedDateTimeIso ?? "latest")
      }`;
      const cachedCountryIssue =
        countryIssueByQueryKey[requestKey] ??
        (countryIssueQueryKeyByIso[normalizedCountryCode] === requestKey
          ? countryIssueByIso[normalizedCountryCode]
          : undefined);
      const fetchedAt =
        countryIssueFetchedAtByQueryKey[requestKey] ??
        countryIssueFetchedAtByIso[normalizedCountryCode] ??
        0;
      const cachedQueryKey = countryIssueQueryKeyByIso[normalizedCountryCode];
      const cacheTtl = cachedCountryIssue
        ? (() => {
            const dataTtl = getCountryIssueCacheTtl(cachedCountryIssue);
            if (dataTtl === 0) return 0;
            return effectivePipelineRunId ? Number.POSITIVE_INFINITY : dataTtl;
          })()
        : COUNTRY_ISSUE_CACHE_TTL_MS;
      const isFreshCache =
        cachedCountryIssue && Date.now() - fetchedAt < cacheTtl;

      if (!options?.force && isFreshCache) {
        if (cachedQueryKey !== requestKey) {
          setCountryIssueData(
            normalizedCountryCode,
            cachedCountryIssue,
            "success",
            requestKey,
          );
        }
        return;
      }

      if (requestedCountryCodeSetRef.current.has(requestKey)) {
        return;
      }

      requestedCountryCodeSetRef.current.add(requestKey);
      latestCountryIssueRequestKeyByIsoRef.current.set(
        normalizedCountryCode,
        requestKey,
      );
      markCountryIssueLoading(normalizedCountryCode);

      getCountryIssueFeed(
        normalizedCountryCode,
        effectivePipelineRunId
          ? { pipelineRunId: effectivePipelineRunId }
          : { asOf: selectedDateTimeIso },
        { dedupe: !options?.force },
      )
        .then((feed) => {
          if (
            latestCountryIssueRequestKeyByIsoRef.current.get(
              normalizedCountryCode,
            ) !== requestKey
          ) {
            return;
          }

          setCountryIssueData(
            normalizedCountryCode,
            mapCountryIssueFeedToCountryIssueData(feed),
            "success",
            requestKey,
          );
        })
        .catch((error) => {
          if (
            latestCountryIssueRequestKeyByIsoRef.current.get(
              normalizedCountryCode,
            ) !== requestKey
          ) {
            return;
          }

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
                  "아직 이 국가의 이슈 데이터를 준비하지 못했어요. 다른 국가를 선택해 보세요.",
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
    [selectedDateTimeIso, selectedPipelineRunId],
  );

  const issuePrefetchCountryCodes = useMemo(() => {
    if (!enableIssuePrefetch) {
      return [];
    }

    if (activeCountries !== null) {
      return activeCountries.map((country) => country.countryCode);
    }

    if (activeCountryCatalogFailed) {
      return [...ISSUE_ENABLED_COUNTRY_CODES];
    }

    return [];
  }, [activeCountries, activeCountryCatalogFailed, enableIssuePrefetch]);

  useEffect(() => {
    if (!enableIssuePrefetch || issuePrefetchCountryCodes.length === 0) {
      return;
    }

    let cancelled = false;
    const query = selectedPipelineRunId
      ? { pipelineRunId: selectedPipelineRunId }
      : { asOf: selectedDateTimeIso };

    getCountryIssueOverview(query)
      .then((overviews) => {
        if (cancelled || !isMountedRef.current) return;

        for (const overview of overviews) {
          const normalizedCountryCode = overview.countryCode.toUpperCase();
          const requestKey = `${normalizedCountryCode}:${
            selectedPipelineRunId
              ? `run:${selectedPipelineRunId}`
              : (selectedDateTimeIso ?? "latest")
          }`;
          useIssueStore
            .getState()
            .setCountryIssueData(
              normalizedCountryCode,
              mapCountryIssueOverviewToCountryIssueData(overview),
              "success",
              requestKey,
            );
        }
      })
      .catch(() => {
        if (cancelled || !isMountedRef.current) return;

        for (const countryCode of issuePrefetchCountryCodes) {
          requestCountryIssueFeed(countryCode);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    enableIssuePrefetch,
    issuePrefetchCountryCodes,
    requestCountryIssueFeed,
    selectedDateTimeIso,
    selectedPipelineRunId,
  ]);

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
    const detailTarget = selectedSubIssue ?? selectedIssue;
    const requiresBackground = !selectedSubIssue;
    const requestKey =
      selectedCountryIso && detailTarget
        ? `${selectedCountryIso}:${detailTarget.id}:${selectedDateTimeIso ?? "latest"}`
        : "";
    const needsSummary = detailTarget
      ? shouldRequestIssueSummaryGeneration(detailTarget, requiresBackground) &&
        !completedSummaryEnsureKeySetRef.current.has(requestKey)
      : false;
    const needsRelatedCountries = Boolean(
      detailTarget &&
        !hasStoredRelatedCountries(detailTarget) &&
        !completedRelatedCountriesKeySetRef.current.has(requestKey),
    );

    if (
      !selectedCountryIso ||
      !detailTarget ||
      !isUuid(detailTarget.id) ||
      (!needsSummary && !needsRelatedCountries)
    ) {
      return;
    }

    if (needsSummary && !requestedDetailIssueIdSetRef.current.has(requestKey)) {
      requestedDetailIssueIdSetRef.current.add(requestKey);
      setIssueSummaryGenerationStateByIssueId((previousState) => ({
        ...previousState,
        [detailTarget.id]: { status: "loading" },
      }));

      fetchIssueDetailEnsure(detailTarget.id, {
        countryCode: selectedCountryIso,
        sections: requiresBackground ? ["SUMMARY", "BACKGROUND"] : ["SUMMARY"],
      })
        .then((response) => {
          if (!isMountedRef.current) return;

          if (!response.success || !response.data) {
            const failedState = {
              status: "failed" as const,
              code: response.error?.code,
              message: response.error?.message,
            };
            setIssueSummaryGenerationStateByIssueId((previousState) => ({
              ...previousState,
              [detailTarget.id]: failedState,
            }));
            return;
          }

          completedSummaryEnsureKeySetRef.current.add(requestKey);
          useIssueStore
            .getState()
            .setIssueDetailData(selectedCountryIso, detailTarget.id, {
              summary: response.data.summary,
            });

          setIssueSummaryGenerationStateByIssueId((previousState) => ({
            ...previousState,
            [detailTarget.id]: { status: "idle" },
          }));
          requestCountryIssueFeed(selectedCountryIso, { force: true });
        })
        .catch((error) => {
          if (!isMountedRef.current) return;
          const apiError = parseApiError(error);
          setIssueSummaryGenerationStateByIssueId((previousState) => ({
            ...previousState,
            [detailTarget.id]: {
              status: "failed",
              code: apiError.code,
              message: apiError.message,
            },
          }));
        })
        .finally(() => {
          requestedDetailIssueIdSetRef.current.delete(requestKey);
        });
    }

    if (
      needsRelatedCountries &&
      !requestedRelatedCountryKeySetRef.current.has(requestKey)
    ) {
      requestedRelatedCountryKeySetRef.current.add(requestKey);
      setRelatedCountryGenerationStateByIssueId((previousState) => ({
        ...previousState,
        [detailTarget.id]: { status: "loading" },
      }));

      fetchIssueRelatedCountries(detailTarget.id, selectedCountryIso)
        .then((response) => {
          if (!isMountedRef.current) return;

          if (!response.success || !response.data) {
            const failedState = {
              status: "failed" as const,
              code: response.error?.code,
              message: response.error?.message,
            };
            setRelatedCountryGenerationStateByIssueId((previousState) => ({
              ...previousState,
              [detailTarget.id]: failedState,
            }));
            return;
          }

          completedRelatedCountriesKeySetRef.current.add(requestKey);
          useIssueStore
            .getState()
            .setIssueDetailData(selectedCountryIso, detailTarget.id, {
              relatedCountries: response.data.map(mapRelatedCountryItem),
            });
          setRelatedCountryGenerationStateByIssueId((previousState) => ({
            ...previousState,
            [detailTarget.id]: { status: "idle" },
          }));
        })
        .catch((error) => {
          if (!isMountedRef.current) return;
          const apiError = parseApiError(error);
          setRelatedCountryGenerationStateByIssueId((previousState) => ({
            ...previousState,
            [detailTarget.id]: {
              status: "failed",
              code: apiError.code,
              message: apiError.message,
            },
          }));
        })
        .finally(() => {
          requestedRelatedCountryKeySetRef.current.delete(requestKey);
        });
    }
  }, [
    requestCountryIssueFeed,
    selectedCountryIso,
    selectedDateTimeIso,
    selectedIssue,
    selectedSubIssue,
  ]);

  useEffect(() => {
    const detailTarget = selectedSubIssue ?? selectedIssue;
    const currentStatus = detailTarget?.summaryStatus?.status;
    if (
      !selectedCountryIso ||
      !detailTarget ||
      !isUuid(detailTarget.id) ||
      !isPendingSummaryStatus(currentStatus)
    ) {
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let attempts = 0;
    const requestKey = `${selectedCountryIso}:${
      selectedDateTimeIso ?? "latest"
    }`;

    const pollSelectedIssueSummary = async () => {
      if (cancelled || inFlight) return;
      if (attempts >= SELECTED_ISSUE_SUMMARY_POLL_MAX_ATTEMPTS) return;

      attempts += 1;
      inFlight = true;
      try {
        const feed = await getCountryIssueFeed(
          selectedCountryIso,
          { asOf: selectedDateTimeIso },
          { dedupe: false },
        );
        if (cancelled || !isMountedRef.current) return;

        const countryIssueData = mapCountryIssueFeedToCountryIssueData(feed);
        useIssueStore
          .getState()
          .setCountryIssueData(
            selectedCountryIso,
            countryIssueData,
            "success",
            requestKey,
          );

        const nextStatus = findIssueSummaryStatus(
          countryIssueData,
          detailTarget.id,
        );
        if (!isPendingSummaryStatus(nextStatus)) {
          cancelled = true;
        }
      } catch {
        // Polling is only a freshness aid; the explicit ensure request owns
        // user-visible error state.
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(
      pollSelectedIssueSummary,
      SELECTED_ISSUE_SUMMARY_POLL_INTERVAL_MS,
    );

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    selectedCountryIso,
    selectedDateTimeIso,
    selectedIssue,
    selectedSubIssue,
  ]);

  const relatedCountries = useMemo<RelatedCountryInfo[]>(() => {
    return getDisplayRelatedCountries({
      countries,
      selectedCountry,
      selectedCountryIso,
      selectedDateTimeIso,
      selectedIssue,
      selectedIssueId,
      selectedSubIssue,
      completedRelatedCountryKeys: completedRelatedCountriesKeySetRef.current,
    });
  }, [
    countries,
    selectedCountry,
    selectedCountryIso,
    selectedDateTimeIso,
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
    const summaryStatus = selectedSubIssue
      ? selectedSubIssue.summaryStatus
      : selectedIssue.summaryStatus;
    if (summaryStatus && !isDisplayableSummaryStatus(summaryStatus)) {
      return "";
    }
    if (selectedSubIssue) {
      return selectedSubIssue.summary || selectedSubIssue.detail || "";
    }
    return selectedIssue.summary;
  }, [selectedIssue, selectedSubIssue]);

  const panelBackgroundKnowledge = useMemo(() => {
    if (!selectedIssue) return "";
    if (selectedSubIssue) {
      return "";
    }
    if (
      selectedIssue.summaryStatus &&
      !isDisplayableSummaryStatus(selectedIssue.summaryStatus)
    ) {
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

  const panelRelatedCountryGenerationState =
    useMemo<IssueSummaryGenerationState>(() => {
      const relationTarget = selectedSubIssue ?? selectedIssue;
      if (!relationTarget) {
        return { status: "idle" };
      }
      const relationTargetId = relationTarget.id;
      const storedState =
        relatedCountryGenerationStateByIssueId[relationTargetId];
      if (storedState) {
        return storedState;
      }
      const requestKey =
        selectedCountryIso && relationTarget
          ? `${selectedCountryIso}:${relationTarget.id}:${selectedDateTimeIso ?? "latest"}`
          : "";
      if (
        isUuid(relationTargetId) &&
        !hasStoredRelatedCountries(relationTarget) &&
        !completedRelatedCountriesKeySetRef.current.has(requestKey)
      ) {
        return { status: "loading" };
      }
      return (
        relatedCountryGenerationStateByIssueId[relationTargetId] ?? {
          status: "idle",
        }
      );
    }, [
      relatedCountryGenerationStateByIssueId,
      selectedCountryIso,
      selectedDateTimeIso,
      selectedIssue,
      selectedSubIssue,
    ]);

  const panelPersonalizedImpact = useMemo(() => {
    return "";
  }, []);

  return {
    centerCountry,
    countryIssueByIso,
    countryNameByIso,
    labelCenterByIso,
    panelBackgroundKnowledge,
    panelIssueSummary,
    panelSummaryGenerationState,
    panelPersonalizedImpact,
    panelRelatedCountryGenerationState,
    relatedCountries,
    relatedCountryCodes,
    requestCountryIssueFeed,
    selectedCountryIssue,
    selectedIssue,
    selectedSubIssue,
  };
}
