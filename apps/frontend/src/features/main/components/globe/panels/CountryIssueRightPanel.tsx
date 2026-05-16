import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  Newspaper,
  PlayCircle,
  Tags,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/action/button";
import { requestArticleTitleTranslation } from "@/features/article/api.client";
import { fetchPersonalizedIssueSummary } from "@/features/issue/api.client";
import { fetchIssueRelatedVideos } from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import type { ChatRelatedVideo } from "@/features/main/components/chatbot/core/chatbot.types";
import { parseBackgroundKnowledge } from "@/features/main/components/globe/lib/backgroundKnowledgePresentation";
import type {
  CountryIssueFeedStatus,
  IssueData,
  IssueSummaryGenerationState,
  IssueSummaryStatusData,
} from "@/features/main/components/globe/lib/globe.types";
import {
  buildSummaryKeywordBadges,
  getSummaryPreview,
  getSummaryTypeLabel,
  isDisplayableSummaryText,
} from "@/features/main/components/globe/lib/summaryPresentation";
import ArticleCard from "@/features/article/components/ArticleCard";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import { surfaceWidth } from "@/lib/surface-size";

type RelatedCountryInfo = {
  iso: string;
  name: string;
  description?: string | null;
  role?: string;
  score?: number;
  evidenceArticleCount?: number;
  sourceCount?: number;
  evidenceType?: string;
  articles?: {
    id: string;
    title: string;
    url: string;
    source?: string;
    sourceName?: string;
    publishedAt?: string | null;
  }[];
};

type CountryIssueRightPanelProps = {
  countryName: string;
  countryCode: string;
  countryIso2?: string | null;
  issues: IssueData[];
  selectedIssueId: string | null;
  selectedSubIssueId: string | null;
  issueSummary: string;
  backgroundKnowledge: string;
  personalizedImpact: string;
  relatedCountries: RelatedCountryInfo[];
  relatedCountryGenerationState?: IssueSummaryGenerationState;
  issueFeedStatus?: CountryIssueFeedStatus;
  summaryGenerationState?: IssueSummaryGenerationState;
  onClose: () => void;
  onSubIssueSelect?: (subIssueId: string) => void;
};

type PersonalizedSummaryStatus =
  | "idle"
  | "loading"
  | "ready"
  | "login-required"
  | "onboarding-required"
  | "fallback";

type PersonalizedSummaryState = {
  status: PersonalizedSummaryStatus;
  content: string | null;
};

type RelatedVideoStatus = "idle" | "loading" | "ready" | "empty" | "error";

type RelatedVideoState = {
  status: RelatedVideoStatus;
  videos: ChatRelatedVideo[];
  errorMessage: string | null;
};

type SummaryViewState = "display" | "loading" | "empty" | "failed";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined) {
  return Boolean(value && UUID_PATTERN.test(value));
}

function getIssueFeedStatusTitle(status: CountryIssueFeedStatus | undefined) {
  if (status?.kind === "not-found") return "아직 지원하지 않는 국가예요";
  if (status?.kind === "empty") return "아직 이슈가 없어요";
  if (status?.kind === "error") return "이슈를 불러오지 못했어요";
  return "이슈를 선택해 주세요";
}

function getIssueFeedStatusMessage(status: CountryIssueFeedStatus | undefined) {
  return (
    status?.message ??
    "이슈를 클릭하면 오른쪽에서 이슈 상세와 서브이슈 목록을 볼 수 있습니다."
  );
}

function getApiError(error: unknown): { code?: string; message?: string } {
  if (!(error instanceof Error)) return {};

  try {
    const parsed = JSON.parse(error.message) as {
      error?: { code?: string; message?: string };
    };
    return parsed.error ?? {};
  } catch {
    return { message: error.message };
  }
}

function isEmptyFallbackSummaryStatus(
  summaryStatus: IssueSummaryStatusData | null | undefined,
) {
  return summaryStatus?.fallbackType === "EMPTY_FALLBACK";
}

function isThinGeneratedSummary(value: string, issueTitle: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  const title = issueTitle.replace(/\s+/g, " ").trim();
  if (!normalized || !title) {
    return true;
  }

  return (
    normalized === title ||
    normalized.includes(`${title} 사안은 ${title}`) ||
    normalized.includes(`${title}라는 내용`) ||
    normalized.includes(`현재는 ${title}과 관련된 상황을 차분히 살펴볼 필요`)
  );
}

function getSummaryViewState(
  summaryGenerationState: IssueSummaryGenerationState | undefined,
  summaryStatus: IssueSummaryStatusData | null | undefined,
  hasDisplayableSummary: boolean,
): SummaryViewState {
  const status = summaryStatus?.status?.toUpperCase() ?? null;
  const fallbackType = summaryStatus?.fallbackType?.toUpperCase() ?? null;

  if (
    status === "READY" &&
    fallbackType !== "EMPTY_FALLBACK" &&
    hasDisplayableSummary
  ) {
    return "display";
  }

  if (
    summaryGenerationState?.status === "loading" ||
    status === "PENDING" ||
    status === "PROCESSING"
  ) {
    return "loading";
  }

  if (fallbackType === "EMPTY_FALLBACK" || status === "SKIPPED") {
    return "empty";
  }

  if (hasDisplayableSummary) {
    return "display";
  }

  if (summaryGenerationState?.status === "failed" || status === "FAILED") {
    return "failed";
  }

  return "loading";
}

function getSummaryStateTitle(viewState: SummaryViewState) {
  if (viewState === "loading") return "요약 준비 중";
  if (viewState === "empty") return "요약 근거 부족";
  if (viewState === "failed") return "요약 확인 필요";
  return "핵심 요약";
}

function getSummaryStateMessage(
  viewState: SummaryViewState,
  summaryGenerationState: IssueSummaryGenerationState | undefined,
  summaryStatus: IssueSummaryStatusData | null | undefined,
) {
  if (viewState === "loading") {
    return summaryStatus?.displayMessage ?? "요약을 준비하고 있습니다.";
  }

  if (viewState === "empty") {
    if ((summaryStatus?.sourceArticleCount ?? 0) <= 0) {
      return "관련 기사 근거가 모이면 요약 카드가 표시됩니다.";
    }

    return "현재 항목은 표시할 수 있는 요약 근거가 부족합니다.";
  }

  if (viewState === "failed") {
    return (
      summaryStatus?.failureMessage ??
      summaryGenerationState?.message ??
      "표시 가능한 요약이 아직 저장되지 않았습니다."
    );
  }

  return "";
}

function getSummaryBadgeClassName(
  summaryStatus: IssueSummaryStatusData | null | undefined,
) {
  const status = summaryStatus?.status?.toUpperCase() ?? null;
  const fallbackType = summaryStatus?.fallbackType?.toUpperCase() ?? null;
  const baseClassName =
    "rounded-full border px-2.5 py-1 text-[11px] font-semibold";

  if (fallbackType === "EMPTY_FALLBACK") {
    return `${baseClassName} border-amber-200/30 bg-amber-300/10 text-amber-100`;
  }

  if (status === "READY" && fallbackType === "EXTRACTIVE_FALLBACK") {
    return `${baseClassName} border-sky-200/30 bg-sky-300/10 text-sky-100`;
  }

  if (status === "READY") {
    return `${baseClassName} border-emerald-200/30 bg-emerald-300/10 text-emerald-100`;
  }

  if (status === "PENDING" || status === "PROCESSING") {
    return `${baseClassName} border-cyan-200/30 bg-cyan-300/10 text-cyan-100`;
  }

  if (status === "FAILED") {
    return `${baseClassName} border-rose-200/30 bg-rose-300/10 text-rose-100`;
  }

  return `${baseClassName} border-indigo-200/30 bg-indigo-300/10 text-indigo-100`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(value: string, keywords: string[]) {
  const activeKeywords = keywords
    .filter((keyword) => keyword.length >= 2)
    .sort((left, right) => right.length - left.length);

  if (activeKeywords.length === 0) return value;

  const matcher = new RegExp(
    `(${activeKeywords.map(escapeRegExp).join("|")})`,
    "gi",
  );

  return value.split(matcher).map((part, index) => {
    const isHighlighted = activeKeywords.some(
      (keyword) => keyword.toLowerCase() === part.toLowerCase(),
    );

    if (!isHighlighted) return part;

    return (
      <mark
        key={`${part}:${index}`}
        className="rounded bg-amber-300/15 px-0.5 font-semibold text-amber-100"
      >
        {part}
      </mark>
    );
  });
}

function formatArticleDate(value: string | null | undefined) {
  if (!value) {
    return "발행일 미상";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => {
      const codePoint = Number(code);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => {
      const codePoint = Number.parseInt(code, 16);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : _;
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function buildYoutubeEmbedSrc(embedUrl: string) {
  try {
    const url = new URL(embedUrl);
    url.searchParams.set("playsinline", "1");
    url.searchParams.set("rel", "0");
    return url.toString();
  } catch {
    const separator = embedUrl.includes("?") ? "&" : "?";
    return `${embedUrl}${separator}playsinline=1&rel=0`;
  }
}

function requestPendingArticleTitleTranslations(
  articles: {
    id: string;
    titleStatus?: { status?: string | null } | null;
  }[],
) {
  articles
    .filter((article) => article.titleStatus?.status === "PENDING")
    .forEach((article) => {
      void requestArticleTitleTranslation(article.id).catch(() => undefined);
    });
}

export default function CountryIssueRightPanel({
  countryName,
  countryCode,
  countryIso2,
  issues,
  selectedIssueId,
  selectedSubIssueId,
  issueSummary,
  backgroundKnowledge,
  personalizedImpact: _personalizedImpact,
  relatedCountries,
  relatedCountryGenerationState,
  issueFeedStatus,
  summaryGenerationState,
  onClose,
  onSubIssueSelect: _onSubIssueSelect,
}: CountryIssueRightPanelProps) {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const selectedDateTimeIso = useUiStore((state) => state.selectedDateTimeIso);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const personaPreferenceVersion = useUiStore(
    (state) => state.personaPreferenceVersion,
  );

  const selectedIssue = useMemo(() => {
    if (!selectedIssueId) return null;
    return issues.find((issue) => issue.id === selectedIssueId) ?? null;
  }, [issues, selectedIssueId]);

  const selectedSubIssue = useMemo(() => {
    if (!selectedIssue || !selectedSubIssueId) return null;
    return (
      selectedIssue.subIssues.find(
        (subIssue) => subIssue.id === selectedSubIssueId,
      ) ?? null
    );
  }, [selectedIssue, selectedSubIssueId]);

  const selectedSummaryArticles = useMemo(
    () =>
      selectedSubIssue
        ? (selectedSubIssue.summaryArticles ?? [])
        : (selectedIssue?.summaryArticles ?? []),
    [selectedIssue?.summaryArticles, selectedSubIssue?.summaryArticles],
  );
  const selectedSummaryStatus = selectedSubIssue
    ? selectedSubIssue.summaryStatus
    : selectedIssue?.summaryStatus;
  const selectedIssueTitle = selectedSubIssue
    ? selectedSubIssue.title
    : (selectedIssue?.title ?? "");
  const summaryPreview = useMemo(
    () => getSummaryPreview(issueSummary),
    [issueSummary],
  );
  const summarySentences = summaryPreview.previewSentences;
  const hasDisplayableSummary =
    isDisplayableSummaryText(issueSummary) &&
    summarySentences.length > 0 &&
    !isThinGeneratedSummary(issueSummary, selectedIssueTitle);
  const summaryViewState = getSummaryViewState(
    summaryGenerationState,
    selectedSummaryStatus,
    hasDisplayableSummary,
  );
  const summaryTypeLabel = getSummaryTypeLabel(selectedSummaryStatus);
  const summaryStateMessage = getSummaryStateMessage(
    summaryViewState,
    summaryGenerationState,
    selectedSummaryStatus,
  );
  const summaryKeywordBadges = useMemo(() => {
    if (!selectedIssue) return [];

    return buildSummaryKeywordBadges({
      issueTitle: selectedSubIssue?.title ?? selectedIssue.title,
      parentIssueTitle: selectedSubIssue ? selectedIssue.title : null,
      countryName,
      countryCode,
    });
  }, [countryCode, countryName, selectedIssue, selectedSubIssue]);
  const backgroundKnowledgeBlocks = useMemo(
    () =>
      selectedSubIssue || isEmptyFallbackSummaryStatus(selectedSummaryStatus)
        ? []
        : parseBackgroundKnowledge(backgroundKnowledge),
    [backgroundKnowledge, selectedSubIssue, selectedSummaryStatus],
  );

  const personalizedSummaryIssueId =
    selectedSubIssue?.id ?? selectedIssue?.id ?? null;
  const [personalizedSummaryState, setPersonalizedSummaryState] =
    useState<PersonalizedSummaryState>({
      status: "idle",
      content: null,
    });

  useEffect(() => {
    if (!personalizedSummaryIssueId || !isUuid(personalizedSummaryIssueId)) {
      setPersonalizedSummaryState({ status: "fallback", content: null });
      return;
    }

    if (!isLoggedIn) {
      setPersonalizedSummaryState({
        status: "login-required",
        content: null,
      });
      return;
    }

    let cancelled = false;
    setPersonalizedSummaryState({ status: "loading", content: null });

    fetchPersonalizedIssueSummary(personalizedSummaryIssueId)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) {
          setPersonalizedSummaryState({ status: "fallback", content: null });
          return;
        }

        setPersonalizedSummaryState({
          status: "ready",
          content: response.data.content,
        });
      })
      .catch((error) => {
        if (cancelled) return;
        const apiError = getApiError(error);
        const code = apiError.code ?? "";
        const message = apiError.message ?? "";

        if (code === "HTTP-401") {
          setPersonalizedSummaryState({
            status: "login-required",
            content: null,
          });
          return;
        }

        if (code === "HTTP-404" && message.includes("온보딩")) {
          setPersonalizedSummaryState({
            status: "onboarding-required",
            content: null,
          });
          return;
        }

        setPersonalizedSummaryState({ status: "fallback", content: null });
      });

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, personaPreferenceVersion, personalizedSummaryIssueId]);

  const displayedPersonalizedImpact = useMemo(() => {
    if (
      personalizedSummaryState.status === "ready" &&
      personalizedSummaryState.content
    ) {
      return personalizedSummaryState.content;
    }

    return "";
  }, [personalizedSummaryState]);

  const issueModeSectionTitle = selectedSubIssue
    ? "서브이슈 분석 모드"
    : "이슈 분석 모드";

  const [isArticleListOpen, setIsArticleListOpen] = useState(false);
  const [isRelatedVideoListOpen, setIsRelatedVideoListOpen] = useState(false);
  const [isSummaryDetailOpen, setIsSummaryDetailOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [isBackgroundDetailOpen, setIsBackgroundDetailOpen] = useState(false);
  const relatedVideoScrollRef = useRef<HTMLDivElement | null>(null);
  const [relatedVideoState, setRelatedVideoState] = useState<RelatedVideoState>(
    {
      status: "idle",
      videos: [],
      errorMessage: null,
    },
  );
  const panelSectionClassName =
    "rounded-[1.15rem] bg-white/[0.04] p-4 shadow-[0_16px_40px_rgba(2,6,23,0.12)]";
  const sectionLabelClassName =
    "text-accent text-xs font-semibold uppercase tracking-[0.16em]";
  const normalizedCountryIso2 =
    countryIso2 && /^[a-z]{2}$/i.test(countryIso2)
      ? countryIso2.toLowerCase()
      : null;
  const flagIconUrl = normalizedCountryIso2
    ? `/api/flags/${normalizedCountryIso2}.png?size=icon`
    : null;
  const canShowBackgroundDetail = backgroundKnowledgeBlocks.some((block) =>
    Boolean(block.body.trim()),
  );

  useEffect(() => {
    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(false);
    setIsSummaryDetailOpen(false);
    setIsBackgroundDetailOpen(false);
    setSelectedVideoId(null);
    setRelatedVideoState({
      status: "idle",
      videos: [],
      errorMessage: null,
    });
  }, [selectedIssueId, selectedSubIssueId]);

  const selectedVideo = useMemo(
    () =>
      relatedVideoState.videos.find(
        (video) => video.videoId === selectedVideoId,
      ) ??
      relatedVideoState.videos[0] ??
      null,
    [relatedVideoState.videos, selectedVideoId],
  );

  const handleRelatedVideoOpen = async () => {
    if (!selectedIssue) return;

    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(true);

    if (
      relatedVideoState.status === "ready" &&
      relatedVideoState.videos.length
    ) {
      return;
    }

    setRelatedVideoState({
      status: "loading",
      videos: [],
      errorMessage: null,
    });
    setSelectedVideoId(null);

    const targetTitle = selectedSubIssue?.title ?? selectedIssue.title;

    try {
      const response = await fetchIssueRelatedVideos({
        countryCode,
        issueId: selectedIssue.id,
        issueTitle: selectedIssue.title,
        subIssueId: selectedSubIssue?.id ?? null,
        subIssueTitle: selectedSubIssue?.title ?? null,
        question: `${targetTitle} 관련 영상 보여줘`,
        asOf: selectedDateTimeIso,
      });

      if (!response.success || !response.data) {
        setRelatedVideoState({
          status: "error",
          videos: [],
          errorMessage:
            response.error?.message ?? "관련 영상을 불러오지 못했습니다.",
        });
        return;
      }

      const videos = response.data.relatedVideos.slice(0, 10);
      setRelatedVideoState({
        status: videos.length > 0 ? "ready" : "empty",
        videos,
        errorMessage: null,
      });
      setSelectedVideoId(videos[0]?.videoId ?? null);
      window.requestAnimationFrame(() => {
        relatedVideoScrollRef.current?.scrollTo({ top: 0 });
      });
    } catch (error) {
      setRelatedVideoState({
        status: "error",
        videos: [],
        errorMessage:
          error instanceof Error
            ? error.message
            : "관련 영상을 불러오지 못했습니다.",
      });
    }
  };

  return (
    <aside
      className="absolute bottom-6 right-6 top-6 z-40 hidden flex-col overflow-hidden rounded-[1.5rem] border border-indigo-200/15 bg-card/75 p-4 shadow-[0_24px_70px_rgba(2,6,23,0.36)] ring-1 ring-white/5 backdrop-blur-xl lg:flex"
      style={{ width: surfaceWidth.rightInspector }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="relative mb-4 flex items-start justify-between gap-3 overflow-hidden border-b border-indigo-200/30 pb-4">
        <div className="relative z-10 pl-2.5">
          <p className="text-muted-foreground text-xs uppercase tracking-[0.16em]">
            Country
          </p>
          <div className="mt-1 flex items-center gap-4">
            <h3 className="text-lg font-semibold text-foreground">
              {countryName}
            </h3>
            {flagIconUrl && (
              <img
                alt={`${countryName} flag`}
                className="h-7 w-10 object-contain drop-shadow-[0_3px_8px_rgba(2,6,23,0.22)]"
                src={flagIconUrl}
              />
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-xs">
            ISO: {countryCode}
          </p>
        </div>
        <Button
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          variant="ghost"
          size="icon-sm"
          className="relative z-10 rounded-full border border-indigo-200/30 bg-card/55 text-muted-foreground hover:bg-card/75 hover:text-foreground"
          aria-label="상세 패널 닫기"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <p className="text-accent mb-4 text-xs uppercase tracking-[0.18em]">
        {issueModeSectionTitle}
      </p>

      {isArticleListOpen ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={sectionLabelClassName}>기사 목록</p>
              <h4 className="mt-1 truncate text-base font-semibold text-foreground">
                {selectedSubIssue
                  ? selectedSubIssue.title
                  : selectedIssue?.title}
              </h4>
            </div>
            <Button
              type="button"
              onClick={() => setIsArticleListOpen(false)}
              variant="ghost"
              size="sm"
              className="shrink-0 border border-indigo-200/25 bg-card/45 text-muted-foreground shadow-none hover:bg-card/70 hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              분석으로
            </Button>
          </div>
          <div className="themed-scrollbar min-h-0 flex-1 overflow-y-auto pb-8 pr-1">
            {selectedSummaryArticles.length > 0 ? (
              <div className="grid gap-3">
                {selectedSummaryArticles.map((article) => (
                  <a
                    key={article.id}
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-[1.15rem] transition-transform hover:-translate-y-0.5"
                  >
                    <ArticleCard
                      title={article.title}
                      source={
                        article.sourceName ?? article.source ?? "출처 미상"
                      }
                      publishedAt={formatArticleDate(article.publishedAt)}
                    />
                  </a>
                ))}
              </div>
            ) : (
              <div className="rounded-[1.15rem] border border-dashed border-indigo-200/30 px-4 py-8 text-center">
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>요약에 사용된 기사를 정리하고 있습니다.</span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : isRelatedVideoListOpen ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={sectionLabelClassName}>관련 영상</p>
              <h4 className="mt-1 truncate text-base font-semibold text-foreground">
                {selectedSubIssue
                  ? selectedSubIssue.title
                  : selectedIssue?.title}
              </h4>
            </div>
            <Button
              type="button"
              onClick={() => setIsRelatedVideoListOpen(false)}
              variant="ghost"
              size="sm"
              className="shrink-0 border border-indigo-200/25 bg-card/45 text-muted-foreground shadow-none hover:bg-card/70 hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              분석으로
            </Button>
          </div>
          <div
            ref={relatedVideoScrollRef}
            className="themed-scrollbar min-h-0 flex-1 overflow-y-auto pb-10 pr-1"
          >
            {relatedVideoState.status === "loading" ? (
              <div className="flex min-h-60 items-center justify-center rounded-[1.15rem] border border-dashed border-indigo-200/30">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  관련 영상을 찾고 있습니다.
                </div>
              </div>
            ) : relatedVideoState.status === "error" ? (
              <div className="rounded-[1.15rem] border border-dashed border-rose-300/35 px-4 py-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  관련 영상을 불러오지 못했습니다.
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {relatedVideoState.errorMessage}
                </p>
              </div>
            ) : relatedVideoState.status === "empty" ? (
              <div className="rounded-[1.15rem] border border-dashed border-indigo-200/30 px-4 py-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  표시할 관련 영상이 없습니다.
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  이 이슈와 직접 연결되는 영상을 아직 찾지 못했습니다.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedVideo && (
                  <section className="overflow-hidden rounded-[1.15rem] border border-indigo-200/20 bg-slate-950/70">
                    <div className="aspect-video w-full bg-black">
                      <iframe
                        className="h-full w-full"
                        src={buildYoutubeEmbedSrc(selectedVideo.embedUrl)}
                        title={decodeHtmlEntities(selectedVideo.title)}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-sm font-semibold text-white">
                        {decodeHtmlEntities(selectedVideo.title)}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-xs text-white/58">
                          {decodeHtmlEntities(selectedVideo.channelTitle)}
                        </p>
                        <a
                          href={selectedVideo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-xs font-semibold text-white/78 transition hover:bg-white/10 hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          YouTube
                        </a>
                      </div>
                    </div>
                  </section>
                )}
                <div className="grid gap-2">
                  {relatedVideoState.videos.map((video, index) => {
                    const title = decodeHtmlEntities(video.title);
                    const channelTitle = decodeHtmlEntities(video.channelTitle);
                    const isSelected = video.videoId === selectedVideo?.videoId;

                    return (
                      <button
                        key={video.videoId}
                        type="button"
                        onClick={() => {
                          setSelectedVideoId(video.videoId);
                          window.requestAnimationFrame(() => {
                            relatedVideoScrollRef.current?.scrollTo({
                              top: 0,
                              behavior: "smooth",
                            });
                          });
                        }}
                        className={`flex gap-3 rounded-[1rem] border p-2 text-left transition ${
                          isSelected
                            ? "border-cyan-100/35 bg-cyan-200/12"
                            : "border-indigo-200/15 bg-white/[0.035] hover:border-indigo-200/30 hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-md bg-slate-950">
                          {video.thumbnailUrl ? (
                            <span
                              className="absolute inset-0 bg-cover bg-center"
                              style={{
                                backgroundImage: `url(${video.thumbnailUrl})`,
                              }}
                            />
                          ) : null}
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {index + 1}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-xs font-semibold leading-5 text-foreground">
                            {title}
                          </span>
                          <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                            {channelTitle}
                          </span>
                          <span className="mt-1 block text-[11px] font-semibold text-cyan-100/70">
                            관련도 {Math.round(video.relevanceScore * 100)}%
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : !selectedIssue ? (
        <div className="text-muted-foreground rounded-[1.15rem] border border-dashed border-indigo-200/30 px-4 py-4 text-sm leading-relaxed">
          <p className="font-semibold text-foreground">
            {getIssueFeedStatusTitle(issueFeedStatus)}
          </p>
          <p className="mt-2">{getIssueFeedStatusMessage(issueFeedStatus)}</p>
          {issueFeedStatus?.code ? (
            <p className="mt-3 inline-flex rounded-md border border-indigo-200/25 bg-background/25 px-2 py-1 font-mono text-xs text-muted-foreground">
              {issueFeedStatus.code}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className={panelSectionClassName}>
            <p className={sectionLabelClassName}>1. 이슈 설명 요약</p>
            <h4 className="mt-1.5 text-base font-semibold text-foreground">
              {selectedSubIssue ? selectedSubIssue.title : selectedIssue.title}
            </h4>
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={getSummaryBadgeClassName(selectedSummaryStatus)}
                >
                  {summaryTypeLabel}
                </span>
                {selectedSummaryStatus?.status ? (
                  <span className="rounded-full border border-border/60 bg-background/20 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    {selectedSummaryStatus.status}
                  </span>
                ) : null}
              </div>

              {summaryViewState === "display" ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-100/85">
                      <Newspaper className="h-3.5 w-3.5" />
                      핵심 요약
                    </div>
                    <div className="space-y-2">
                      {summarySentences.map((sentence, index) => (
                        <div
                          key={`${sentence}:${index}`}
                          className="flex gap-3 rounded-xl border border-indigo-200/15 bg-background/18 px-3 py-2.5"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-cyan-100/25 bg-cyan-300/10 text-[11px] font-semibold text-cyan-100">
                            {index + 1}
                          </span>
                          <p className="text-sm leading-6 text-muted-foreground">
                            {renderHighlightedText(
                              sentence,
                              summaryKeywordBadges,
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                    {summaryPreview.hasMore ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-expanded={isSummaryDetailOpen}
                          onClick={() =>
                            setIsSummaryDetailOpen((isOpen) => !isOpen)
                          }
                          className="border-cyan-100/20 bg-cyan-300/10 text-xs font-semibold text-cyan-50 shadow-none hover:bg-cyan-300/20 hover:text-cyan-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {isSummaryDetailOpen
                            ? "간단히 보기"
                            : "이슈 상세보기"}
                        </Button>
                      </div>
                    ) : null}
                    {isSummaryDetailOpen ? (
                      <div className="rounded-xl border border-indigo-200/15 bg-background/16 px-3 py-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-100/85">
                          <FileText className="h-3.5 w-3.5" />
                          전체 요약
                        </div>
                        <div className="mt-2 space-y-2">
                          {summaryPreview.fullSentences.map(
                            (sentence, index) => (
                              <p
                                key={`full:${sentence}:${index}`}
                                className="text-sm leading-6 text-muted-foreground"
                              >
                                {renderHighlightedText(
                                  sentence,
                                  summaryKeywordBadges,
                                )}
                              </p>
                            ),
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {summaryKeywordBadges.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-sky-100/80">
                        <Tags className="h-3.5 w-3.5" />
                        주요 키워드
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {summaryKeywordBadges.map((keyword) => (
                          <span
                            key={keyword}
                            className="rounded-full border border-sky-200/25 bg-sky-300/10 px-2.5 py-1 text-[11px] font-semibold text-sky-100"
                          >
                            {keyword}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-indigo-200/25 bg-background/15 px-3 py-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    {summaryViewState === "loading" ? (
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-100" />
                    ) : null}
                    {getSummaryStateTitle(summaryViewState)}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {summaryStateMessage}
                  </p>
                </div>
              )}
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                onClick={handleRelatedVideoOpen}
                variant="outline"
                size="sm"
                className="border-border/80 bg-background/20 text-foreground shadow-none hover:bg-background/35 hover:text-foreground"
              >
                <PlayCircle className="h-4 w-4" />
                관련영상 보기
              </Button>
              <Button
                onClick={() => {
                  setIsArticleListOpen(true);
                  requestPendingArticleTitleTranslations(
                    selectedSummaryArticles,
                  );
                }}
                variant="outline"
                size="sm"
                className="border-border/80 bg-background/20 text-foreground shadow-none hover:bg-background/35 hover:text-foreground"
              >
                기사목록 보기
              </Button>
            </div>
          </div>

          <div className={panelSectionClassName}>
            <p className={sectionLabelClassName}>
              {selectedSubIssue
                ? "2. 국가 간 연관관계"
                : "2. 이슈와 연관 국가 뽑기"}
            </p>
            {relatedCountries.length === 0 ? (
              relatedCountryGenerationState?.status === "loading" ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-indigo-200/15 bg-background/20 px-3 py-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {selectedSubIssue
                      ? "서브이슈의 국가별 영향을 분석하고 있습니다."
                      : "이슈의 국가별 영향을 분석하고 있습니다."}
                  </span>
                </div>
              ) : (
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  이 이슈에서 별도로 표시할 연관 국가가 없어요.
                </p>
              )
            ) : (
              <div className="mt-2 space-y-2">
                {relatedCountries.map((country) => (
                  <div
                    key={country.iso}
                    className="rounded-xl bg-white/[0.02] px-3 py-2.5 backdrop-blur-xl"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {country.name} ({country.iso})
                      </p>
                    </div>
                    {country.description?.trim() ? (
                      <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                        {country.description}
                      </p>
                    ) : (
                      <div className="text-muted-foreground mt-2 flex items-center gap-2 text-xs">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>국가별 영향을 정리하고 있습니다.</span>
                      </div>
                    )}
                    {country.articles && country.articles.length > 0 ? (
                      <div className="mt-2 space-y-1.5">
                        {country.articles.slice(0, 2).map((article) => (
                          <a
                            key={article.id}
                            href={article.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-lg border border-indigo-200/15 bg-background/20 px-2.5 py-2 text-xs transition hover:border-indigo-200/30 hover:bg-background/35"
                          >
                            <span className="line-clamp-1 font-medium text-foreground">
                              {article.title}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-muted-foreground">
                              {article.sourceName ??
                                article.source ??
                                "출처 미상"}
                            </span>
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          {!selectedSubIssue && (
            <div className={panelSectionClassName}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={sectionLabelClassName}>3. 배경지식</p>
                {canShowBackgroundDetail ? (
                  <Button
                    type="button"
                    onClick={() =>
                      setIsBackgroundDetailOpen((isOpen) => !isOpen)
                    }
                    aria-expanded={isBackgroundDetailOpen}
                    variant="outline"
                    size="sm"
                    className="h-8 border-border/70 bg-background/20 px-2.5 text-xs text-foreground shadow-none hover:bg-background/35 hover:text-foreground"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {isBackgroundDetailOpen
                      ? "배경지식 접기"
                      : "배경지식 자세히 보기"}
                  </Button>
                ) : null}
              </div>
              {backgroundKnowledgeBlocks.length === 0 ? (
                <div className="text-muted-foreground mt-3 flex items-center gap-2 rounded-xl border border-indigo-200/15 bg-background/20 px-3 py-3 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>배경지식을 정리하고 있습니다.</span>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  {backgroundKnowledgeBlocks.map((block, index) => (
                    <section
                      key={`${block.title ?? block.body}:${index}`}
                      className="rounded-xl border border-indigo-200/15 bg-background/14 px-3 py-3 transition"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-cyan-100/25 bg-cyan-300/10 text-[11px] font-semibold text-cyan-100">
                          {index + 1}
                        </span>
                        <p className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                          {block.title ??
                            block.stage ??
                            `배경지식 ${index + 1}`}
                        </p>
                        {block.stage ? (
                          <span className="rounded-full border border-border/70 bg-background/25 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {block.stage}
                          </span>
                        ) : null}
                      </div>
                      {isBackgroundDetailOpen && block.body ? (
                        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                          {block.body}
                        </p>
                      ) : null}
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className={panelSectionClassName}>
            <p className={sectionLabelClassName}>
              {selectedSubIssue ? "3. 개인화" : "4. 개인화"}
            </p>
            {personalizedSummaryState.status === "ready" &&
            displayedPersonalizedImpact ? (
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {displayedPersonalizedImpact}
              </p>
            ) : personalizedSummaryState.status === "login-required" ? (
              <div className="relative mt-3 overflow-hidden rounded-xl">
                <div
                  className="select-none space-y-2 blur-sm"
                  aria-hidden="true"
                >
                  <div className="h-3 w-full rounded bg-white/10" />
                  <div className="h-3 w-5/6 rounded bg-white/10" />
                  <div className="h-3 w-4/5 rounded bg-white/10" />
                  <div className="h-3 w-full rounded bg-white/10" />
                  <div className="h-3 w-3/4 rounded bg-white/10" />
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-card/80 backdrop-blur-sm">
                    <Lock className="h-4 w-4 text-white/70" />
                  </div>
                  <p className="text-xs font-semibold text-white/80">
                    <button
                      type="button"
                      onClick={openLoginModal}
                      className="underline underline-offset-2 transition-colors hover:text-white"
                    >
                      로그인
                    </button>
                    이 필요한 기능입니다.
                  </p>
                </div>
              </div>
            ) : personalizedSummaryState.status === "fallback" ? null : (
              <div className="text-muted-foreground mt-3 flex items-center gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>맞춤 요약을 정리하고 있습니다.</span>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
