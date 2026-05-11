import { ArrowLeft, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/action/button";
import { fetchPersonalizedIssueSummary } from "@/features/issue/api.client";
import type {
  CountryIssueFeedStatus,
  IssueData,
} from "@/features/main/components/globe/lib/globe.types";
import ArticleCard from "@/features/article/components/ArticleCard";
import { useAuthStore } from "@/store/auth-store";
import { surfaceWidth } from "@/lib/surface-size";

type RelatedCountryInfo = {
  iso: string;
  name: string;
  description: string;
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
  issueFeedStatus?: CountryIssueFeedStatus;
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

const BACKGROUND_STAGE_PATTERN =
  /\s[-–—]\s*(기본 배경|발단|갈등\/문제 발생|상황 확대|최근 전개)$/;
const LEGACY_BACKGROUND_STAGE_PATTERN =
  /\s*\((기본 배경|발단|갈등\/문제 발생|상황 확대|최근 전개)\)\s*$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (status?.kind === "not-found") return "국가 코드 미등록";
  if (status?.kind === "empty") return "이슈 데이터 없음";
  if (status?.kind === "error") return "이슈 API 오류";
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

export default function CountryIssueRightPanel({
  countryName,
  countryCode,
  countryIso2,
  issues,
  selectedIssueId,
  selectedSubIssueId,
  issueSummary,
  backgroundKnowledge,
  personalizedImpact,
  relatedCountries,
  issueFeedStatus,
  onClose,
  onSubIssueSelect: _onSubIssueSelect,
}: CountryIssueRightPanelProps) {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);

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
      selectedSubIssue?.summaryArticles?.length
        ? selectedSubIssue.summaryArticles
        : (selectedIssue?.summaryArticles ?? []),
    [selectedIssue?.summaryArticles, selectedSubIssue?.summaryArticles],
  );

  const backgroundKnowledgeBlocks = useMemo(
    () =>
      selectedSubIssue ? [] : parseBackgroundKnowledge(backgroundKnowledge),
    [backgroundKnowledge, selectedSubIssue],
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

    if (personalizedSummaryState.status === "loading") {
      return "맞춤 요약을 불러오는 중입니다.";
    }

    if (personalizedSummaryState.status === "login-required") {
      return "로그인 후 맞춤 요약을 확인할 수 있습니다.";
    }

    if (personalizedSummaryState.status === "onboarding-required") {
      return "온보딩을 완료하면 관심사와 프로필에 맞춘 요약을 제공할 수 있습니다.";
    }

    return personalizedImpact;
  }, [personalizedImpact, personalizedSummaryState]);

  const issueModeSectionTitle = selectedSubIssue
    ? "서브이슈 분석 모드"
    : "이슈 분석 모드";

  const [isArticleListOpen, setIsArticleListOpen] = useState(false);
  const panelSectionClassName =
    "rounded-[1.15rem] bg-white/[0.04] p-4 shadow-[0_16px_40px_rgba(2,6,23,0.12)]";
  const sectionLabelClassName =
    "text-accent text-xs font-semibold uppercase tracking-[0.16em]";
  const normalizedCountryIso2 =
    countryIso2 && /^[a-z]{2}$/i.test(countryIso2)
      ? countryIso2.toLowerCase()
      : null;
  const flagImageUrl = normalizedCountryIso2
    ? `/api/flags/${normalizedCountryIso2}.png`
    : null;
  const flagFadeMask =
    "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.28) 12%, rgba(0,0,0,0.7) 36%, black 72%)";

  useEffect(() => {
    setIsArticleListOpen(false);
  }, [selectedIssueId, selectedSubIssueId]);

  return (
    <aside
      className="absolute bottom-6 right-6 top-6 z-40 hidden flex-col overflow-hidden rounded-[1.5rem] border border-indigo-200/15 bg-card/75 p-4 shadow-[0_24px_70px_rgba(2,6,23,0.36)] ring-1 ring-white/5 backdrop-blur-xl lg:flex"
      style={{ width: surfaceWidth.rightInspector }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="relative -mx-4 -mt-4 mb-4 flex items-start justify-between gap-3 overflow-hidden border-b border-indigo-200/30 px-4 pb-4 pt-4">
        {flagImageUrl && (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-[82%] opacity-42"
            style={{
              backgroundImage: `url(${flagImageUrl})`,
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
              backgroundSize: "100% 100%",
              WebkitMaskImage: flagFadeMask,
              maskImage: flagFadeMask,
            }}
          />
        )}
        {flagImageUrl && (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-[72%] bg-background/20"
            style={{
              WebkitMaskImage: flagFadeMask,
              maskImage: flagFadeMask,
            }}
          />
        )}
        <div className="relative z-10">
          <p className="text-muted-foreground text-xs uppercase tracking-[0.16em]">
            Country
          </p>
          <h3 className="mt-1 text-lg font-semibold text-foreground">
            {countryName}
          </h3>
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
        <div className="min-h-0 flex-1 overflow-hidden">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={sectionLabelClassName}>기사 목록</p>
              <h4 className="mt-1 truncate text-base font-semibold text-foreground">
                {selectedSubIssue ? selectedSubIssue.title : selectedIssue?.title}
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
          <div className="min-h-0 flex-1 themed-scrollbar max-h-[calc(100dvh-13rem)] overflow-y-auto pr-1">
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
                <p className="text-sm font-medium text-foreground">
                  연결된 근거 기사가 없습니다.
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  요약 생성이 완료되면 사용된 기사 목록이 표시됩니다.
                </p>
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
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {issueSummary}
            </p>
            <div className="mt-3 flex justify-end">
              <Button
                onClick={() => setIsArticleListOpen(true)}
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
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {selectedSubIssue
                  ? "국가 간 연관관계 데이터를 준비 중입니다."
                  : "연관 국가 데이터를 준비 중입니다."}
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {relatedCountries.map((country) => (
                  <div
                    key={country.iso}
                    className="rounded-xl bg-white/[0.02] px-3 py-2.5 backdrop-blur-xl"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {country.name} ({country.iso})
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                      {country.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!selectedSubIssue && (
            <div className={panelSectionClassName}>
              <p className={sectionLabelClassName}>3. 배경지식</p>
              {backgroundKnowledgeBlocks.length === 0 ? (
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  배경지식을 준비 중입니다.
                </p>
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
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {displayedPersonalizedImpact}
            </p>
          </div>
        </div>
      )}

    </aside>
  );
}
