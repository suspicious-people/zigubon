import { ArrowLeft, ExternalLink, Loader2, PlayCircle, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/action/button";
import { requestArticleTitleTranslation } from "@/features/article/api.client";
import { fetchPersonalizedIssueSummary } from "@/features/issue/api.client";
import { fetchIssueRelatedVideos } from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import type { ChatRelatedVideo } from "@/features/main/components/chatbot/core/chatbot.types";
import type {
  CountryIssueFeedStatus,
  IssueData,
  IssueSummaryGenerationState,
  IssueSummaryStatusData,
} from "@/features/main/components/globe/lib/globe.types";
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

type BackgroundKnowledgeBlock = {
  title: string | null;
  stage: string | null;
  body: string;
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

const BACKGROUND_STAGE_PATTERN =
  /\s[-–—]\s*(기본 배경|발단|갈등\/문제 발생|상황 확대|최근 전개)$/;
const LEGACY_BACKGROUND_STAGE_PATTERN =
  /\s*\((기본 배경|발단|갈등\/문제 발생|상황 확대|최근 전개)\)\s*$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUMMARY_FALLBACK_TYPE_NORMAL = "NORMAL";

function splitBackgroundKnowledgeBlocks(value: string): string[][] {
  const lines = value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const blocks: string[][] = [];
  let currentBlock: string[] = [];

  for (const line of lines) {
    if (BACKGROUND_STAGE_PATTERN.test(line) && currentBlock.length > 0) {
      blocks.push(currentBlock);
      currentBlock = [line];
      continue;
    }

    currentBlock.push(line);
  }

  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  if (blocks.length === 1 && !BACKGROUND_STAGE_PATTERN.test(blocks[0][0])) {
    return lines.length > 2
      ? Array.from({ length: Math.ceil(lines.length / 2) }, (_, index) =>
          lines.slice(index * 2, index * 2 + 2),
        )
      : blocks;
  }

  return blocks;
}

function normalizeBackgroundKnowledgeBlock(
  lines: string[],
): BackgroundKnowledgeBlock | null {
  if (lines.length === 0) return null;

  const titleMatch = lines[0].match(BACKGROUND_STAGE_PATTERN);
  const title = titleMatch
    ? lines[0].replace(BACKGROUND_STAGE_PATTERN, "")
    : lines[0];
  const legacyBody = lines.slice(1).join(" ");
  const legacyStageMatch = legacyBody.match(LEGACY_BACKGROUND_STAGE_PATTERN);
  const body = legacyStageMatch
    ? legacyBody.replace(LEGACY_BACKGROUND_STAGE_PATTERN, "").trim()
    : legacyBody;

  if (lines.length === 1) {
    return {
      title: titleMatch ? title : null,
      stage: titleMatch?.[1] ?? null,
      body: titleMatch ? "" : lines[0],
    };
  }

  return {
    title,
    stage: titleMatch?.[1] ?? legacyStageMatch?.[1] ?? null,
    body,
  };
}

function parseBackgroundKnowledge(value: string): BackgroundKnowledgeBlock[] {
  const normalized = value.trim();
  if (!normalized) return [];

  return splitBackgroundKnowledgeBlocks(normalized)
    .map(normalizeBackgroundKnowledgeBlock)
    .filter((block): block is BackgroundKnowledgeBlock => block !== null);
}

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

function isFallbackSummaryStatus(
  summaryStatus: IssueSummaryStatusData | null | undefined,
) {
  return Boolean(
    summaryStatus?.fallbackType &&
      summaryStatus.fallbackType !== SUMMARY_FALLBACK_TYPE_NORMAL,
  );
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

function shouldShowSummarySpinner(
  value: string,
  issueTitle: string,
  summaryGenerationState: IssueSummaryGenerationState | undefined,
  summaryStatus: IssueSummaryStatusData | null | undefined,
) {
  if (summaryGenerationState?.status === "loading") {
    return true;
  }
  return (
    summaryGenerationState?.status === "failed" ||
    isFallbackSummaryStatus(summaryStatus) ||
    isThinGeneratedSummary(value, issueTitle)
  );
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
  const shouldDisplaySummarySpinner = shouldShowSummarySpinner(
    issueSummary,
    selectedIssueTitle,
    summaryGenerationState,
    selectedSummaryStatus,
  );
  const backgroundKnowledgeBlocks = useMemo(
    () =>
      selectedSubIssue || isFallbackSummaryStatus(selectedSummaryStatus)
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
  }, [isLoggedIn, personalizedSummaryIssueId]);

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
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const relatedVideoScrollRef = useRef<HTMLDivElement | null>(null);
  const [relatedVideoState, setRelatedVideoState] =
    useState<RelatedVideoState>({
      status: "idle",
      videos: [],
      errorMessage: null,
    });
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

  useEffect(() => {
    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(false);
    setSelectedVideoId(null);
    setRelatedVideoState({
      status: "idle",
      videos: [],
      errorMessage: null,
    });
  }, [selectedIssueId, selectedSubIssueId]);

  const selectedVideo = useMemo(
    () =>
      relatedVideoState.videos.find((video) => video.videoId === selectedVideoId) ??
      relatedVideoState.videos[0] ??
      null,
    [relatedVideoState.videos, selectedVideoId],
  );

  const handleRelatedVideoOpen = async () => {
    if (!selectedIssue) return;

    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(true);

    if (relatedVideoState.status === "ready" && relatedVideoState.videos.length) {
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
            {shouldDisplaySummarySpinner ? (
              <div className="text-muted-foreground mt-3 flex items-center gap-2 rounded-xl border border-indigo-200/15 bg-background/20 px-3 py-3 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>이슈 요약을 정리하고 있습니다.</span>
              </div>
            ) : (
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {issueSummary}
              </p>
            )}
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
                  requestPendingArticleTitleTranslations(selectedSummaryArticles);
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
              <p className={sectionLabelClassName}>3. 배경지식</p>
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
                      className="space-y-1"
                    >
                      {block.title ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-foreground">
                            {block.title}
                          </p>
                          {block.stage ? (
                            <span className="rounded-full border border-border/70 bg-background/25 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {block.stage}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      {block.body ? (
                        <p className="text-muted-foreground text-sm leading-relaxed">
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
            ) : (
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
