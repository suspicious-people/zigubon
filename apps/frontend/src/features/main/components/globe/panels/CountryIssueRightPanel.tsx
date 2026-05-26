import {
  ArrowLeft,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  MessageCircle,
  Network,
  Loader2,
  Lock,
  Newspaper,
  PlayCircle,
  Search,
  Tags,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/action/button";
import { Input } from "@/components/ui/form/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlay/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlay/tooltip";
import { requestArticleTitleTranslation } from "@/features/article/api.client";
import { getCountryPerspectiveSearchCountriesFromApi } from "@/features/country/api.client";
import type { CountryPerspectiveSearchCountry } from "@/features/country/types";
import { fetchPersonalizedIssueSummary } from "@/features/issue/api.client";
import {
  answerIssueQuestion,
  fetchIssueRelatedVideos,
} from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import type { ChatRelatedVideo } from "@/features/main/components/chatbot/core/chatbot.types";
import { parseBackgroundKnowledge } from "@/features/main/components/globe/lib/backgroundKnowledgePresentation";
import { getIssueFreshnessMeta } from "@/features/main/components/globe/lib/issueFreshness";
import {
  getRelatedCountryLinkTone,
  normalizeCountryIso2,
} from "@/features/main/components/globe/lib/globeVisualization.shared";
import type {
  CountryIssueFeedStatus,
  IssueData,
  IssueSummaryGenerationState,
  IssueSummaryStatusData,
  RelatedCountryLinkTone,
} from "@/features/main/components/globe/lib/globe.types";
import {
  buildSummaryKeywordBadges,
  getSummaryPreview,
  isDisplayableSummaryText,
} from "@/features/main/components/globe/lib/summaryPresentation";
import ArticleCard from "@/features/article/components/ArticleCard";
import { usePersonas } from "@/features/profile/hooks";
import type { PersonaProfile } from "@/features/profile/types";
import { useAuthStore } from "@/store/auth-store";
import { useUiStore } from "@/store/ui-store";
import { surfaceWidth } from "@/lib/surface-size";
import type { PointerEvent } from "react";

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
  isRelatedCountryLinkViewOpen?: boolean;
  countryReactionDetailRequest?: CountryReactionDetailRequest | null;
  issueFeedStatus?: CountryIssueFeedStatus;
  summaryGenerationState?: IssueSummaryGenerationState;
  onClose: () => void;
  onSubIssueSelect?: (subIssueId: string) => void;
  onArticleTitlesRefresh?: () => void;
  onRelatedCountryLinkViewToggle?: () => void;
  onRelatedCountryPerspectiveOpen?: (countryIso: string) => void;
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
  highlightKeywords: string[];
};

type RelatedVideoStatus = "idle" | "loading" | "ready" | "empty" | "error";

type RelatedVideoState = {
  status: RelatedVideoStatus;
  videos: ChatRelatedVideo[];
  errorMessage: string | null;
};

type CountryReactionStatus = "idle" | "loading" | "ready" | "empty" | "error";

type CountryReactionSource = {
  title: string;
  url: string | null;
  sourceName: string | null;
};

type CountryReactionEntry = {
  status: CountryReactionStatus;
  answer: string | null;
  answerSections: CountryReactionBlock[];
  sources: CountryReactionSource[];
  errorMessage: string | null;
};

type CountryReactionBlockTone = "primary" | "evidence" | "warning" | "neutral";

type CountryReactionBlock = {
  label: string;
  body: string;
  tone: CountryReactionBlockTone;
};

type CountryReactionState = {
  selectedCountryIso: string | null;
  entries: Record<string, CountryReactionEntry>;
};

type CountryReactionDetailRequest = {
  id: number;
  countryIso: string;
};

type TextFlipPointerState = {
  x: number;
  y: number;
  moved: boolean;
};

type SummaryViewState = "display" | "loading" | "empty" | "failed";
type BackgroundViewState = "display" | "loading" | "empty" | "failed";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ARTICLE_TITLE_TRANSLATION_POLL_INTERVAL_MS = 2500;
const ARTICLE_TITLE_TRANSLATION_POLL_MAX_ATTEMPTS = 12;

function isUuid(value: string | null | undefined) {
  return Boolean(value && UUID_PATTERN.test(value));
}

function toggleStringValue(values: string[], value: string) {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

function getCountryFlagIconUrl(countryCode: string | null | undefined) {
  const isoAlpha2 = normalizeCountryIso2(countryCode);
  if (!isoAlpha2) return null;

  return `/api/flags/${isoAlpha2.toLowerCase()}.png?size=icon`;
}

function getRelatedCountryToneMeta(tone: RelatedCountryLinkTone) {
  if (tone === "opportunity") {
    return {
      label: "기회",
      description:
        "이 이슈가 해당 국가에 시장 확대나 협력 가능성 같은 기회로 이어질 수 있습니다.",
      className:
        "border-sky-300/40 bg-sky-400/12 text-sky-100 shadow-[0_0_14px_rgba(56,189,248,0.15)]",
      dotClassName: "bg-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.7)]",
    };
  }

  if (tone === "risk") {
    return {
      label: "리스크",
      description:
        "이 이슈가 해당 국가에 비용 부담, 공급 차질, 정책 압박 같은 리스크로 이어질 수 있습니다.",
      className:
        "border-rose-300/40 bg-rose-400/12 text-rose-100 shadow-[0_0_14px_rgba(251,113,133,0.15)]",
      dotClassName: "bg-rose-300 shadow-[0_0_10px_rgba(251,113,133,0.7)]",
    };
  }

  if (tone === "mixed") {
    return {
      label: "혼재",
      description:
        "이 이슈는 해당 국가에 기회와 리스크가 함께 나타날 수 있어 방향을 단정하기 어렵습니다.",
      className:
        "border-yellow-200/40 bg-yellow-300/12 text-yellow-100 shadow-[0_0_14px_rgba(250,204,21,0.13)]",
      dotClassName: "bg-yellow-200 shadow-[0_0_10px_rgba(250,204,21,0.65)]",
    };
  }

  return {
    label: "판단 보류",
    description:
      "현재 근거만으로는 이 국가에 기회인지 리스크인지 명확하게 판단하기 어렵습니다.",
    className:
      "border-slate-300/24 bg-slate-300/8 text-slate-200/78 shadow-none",
    dotClassName: "bg-slate-300/70",
  };
}

function getRelatedCountryEvidenceLabel(
  country: RelatedCountryInfo,
  generationState?: IssueSummaryGenerationState,
) {
  const linkedArticles = country.articles ?? [];
  const evidenceArticleCount =
    linkedArticles.length || country.evidenceArticleCount || 0;
  const sourceCount =
    linkedArticles.length > 0
      ? new Set(
          linkedArticles
            .map((article) => article.sourceName ?? article.source)
            .filter(Boolean),
        ).size
      : country.sourceCount || 0;

  if (
    evidenceArticleCount === 0 &&
    sourceCount === 0 &&
    generationState?.status === "loading"
  ) {
    return "근거 정리중";
  }

  if (
    evidenceArticleCount === 0 &&
    sourceCount === 0 &&
    generationState?.status === "failed"
  ) {
    return "근거 확인 필요";
  }

  if (evidenceArticleCount > 0 && sourceCount > 0) {
    return `근거 기사 ${evidenceArticleCount}건 · 출처 ${sourceCount}곳`;
  }

  if (evidenceArticleCount > 0) {
    return `근거 기사 ${evidenceArticleCount}건`;
  }

  if (sourceCount > 0) {
    return `출처 ${sourceCount}곳`;
  }

  return "반응 검색 가능";
}

function getCountryReactionBlockMeta(rawLabel: string): {
  label: string;
  tone: CountryReactionBlockTone;
} {
  const label = rawLabel.trim();

  if (/^(핵심|요약|결론|판단)$/i.test(label)) {
    return { label: label === "핵심" ? "핵심 해석" : label, tone: "primary" };
  }

  if (/^(근거|출처|자료|보도)$/i.test(label)) {
    return { label, tone: "evidence" };
  }

  if (/^(주의|유의|한계|변수)$/i.test(label)) {
    return { label, tone: "warning" };
  }

  if (/^(영향|전망|시사점|맥락)$/i.test(label)) {
    return { label, tone: "neutral" };
  }

  return { label: label || "설명", tone: "neutral" };
}

function getCountryReactionBlockToneFromKind(
  kind: string | null | undefined,
  label: string,
): CountryReactionBlockTone {
  const normalizedKind = kind?.trim().toUpperCase();
  if (normalizedKind === "CONCLUSION") return "primary";
  if (normalizedKind === "EVIDENCE") return "evidence";
  if (normalizedKind === "CAUTION") return "warning";
  return getCountryReactionBlockMeta(label).tone;
}

function cleanCountryPerspectiveAnswer(value: string | null | undefined) {
  const cleaned = (value ?? "")
    .split("\n")
    .map((line) =>
      line.replace(/\s*(?:소스|출처)\s*[:：]\s*.+$/i, "").trimEnd(),
    )
    .filter((line) => !/^\s*(?:소스|출처)\s*[:：]/i.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return softenCountryReactionTone(cleaned);
}

function softenCountryReactionTone(value: string) {
  return value
    .replace(/확정적이지 않습니다/g, "아직 확정적이지 않아요")
    .replace(/어렵습니다/g, "어려워요")
    .replace(/부족합니다/g, "부족해요")
    .replace(/않겠습니다/g, "않을게요")
    .replace(/않습니다/g, "않아요")
    .replace(/아닙니다/g, "아니에요")
    .replace(/입니다/g, "이에요")
    .replace(/합니다/g, "해요")
    .replace(/있습니다/g, "있어요")
    .replace(/없습니다/g, "없어요")
    .replace(/됩니다/g, "돼요")
    .replace(/했습니다/g, "했어요")
    .replace(/됐습니다/g, "됐어요")
    .replace(/되었습니다/g, "되었어요")
    .replace(/되고 있습니다/g, "되고 있어요")
    .replace(/하고 있습니다/g, "하고 있어요")
    .replace(/보고 있습니다/g, "보고 있어요")
    .replace(/주장하고 있습니다/g, "주장하고 있어요")
    .replace(/강조되고 있습니다/g, "강조되고 있어요")
    .replace(/명시했습니다/g, "명시했어요")
    .replace(/제기했습니다/g, "제기했어요");
}

function normalizeCountryReactionBlocks(
  sections:
    | Array<{
        kind?: string | null;
        label?: string | null;
        content?: string | null;
      }>
    | null
    | undefined,
): CountryReactionBlock[] {
  return (
    sections
      ?.map((section) => {
        const content = cleanCountryPerspectiveAnswer(section.content ?? "");
        if (!content) return null;
        const label = section.label?.trim() || "설명";
        return {
          label,
          body: content,
          tone: getCountryReactionBlockToneFromKind(section.kind, label),
        };
      })
      .filter((block): block is CountryReactionBlock => Boolean(block)) ?? []
  );
}

function parseCountryReactionBlocks(
  answer: string | null | undefined,
): CountryReactionBlock[] {
  const normalizedAnswer = cleanCountryPerspectiveAnswer(answer).replace(
    /\r\n/g,
    "\n",
  );
  if (!normalizedAnswer) {
    return [];
  }

  const blocks: CountryReactionBlock[] = [];
  const activeLabels = [
    "핵심",
    "요약",
    "결론",
    "판단",
    "근거",
    "출처",
    "자료",
    "보도",
    "주의",
    "유의",
    "한계",
    "변수",
    "영향",
    "전망",
    "시사점",
    "맥락",
  ].join("|");
  const normalizedSections = normalizedAnswer.replace(
    new RegExp(`\\n(?=(${activeLabels})\\s*[:：])`, "g"),
    "\n\n",
  );
  const paragraphs = normalizedSections
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  let unlabeledIndex = 0;

  paragraphs.forEach((paragraph) => {
    const labelMatch = paragraph.match(
      /^([^:：\n]{1,16})\s*[:：]\s*([\s\S]+)$/,
    );
    if (labelMatch) {
      const meta = getCountryReactionBlockMeta(labelMatch[1]);
      blocks.push({
        ...meta,
        body: labelMatch[2].trim(),
      });
      return;
    }

    const meta =
      unlabeledIndex === 0
        ? { label: "핵심 해석", tone: "primary" as const }
        : { label: "추가 설명", tone: "neutral" as const };
    unlabeledIndex += 1;

    blocks.push({
      ...meta,
      body: paragraph,
    });
  });

  return blocks;
}

function getCountryReactionBlockTheme(tone: CountryReactionBlockTone) {
  if (tone === "primary") {
    return {
      labelClassName: "text-sky-100",
      dotClassName: "bg-sky-300",
      cardClassName: "border-sky-300/45 bg-sky-400/15 text-sky-50",
    };
  }

  if (tone === "evidence") {
    return {
      labelClassName: "text-emerald-100",
      dotClassName: "bg-emerald-300",
      cardClassName: "border-emerald-300/42 bg-emerald-400/13 text-emerald-50",
    };
  }

  if (tone === "warning") {
    return {
      labelClassName: "text-amber-100",
      dotClassName: "bg-amber-300",
      cardClassName: "border-amber-300/48 bg-amber-300/15 text-amber-50",
    };
  }

  return {
    labelClassName: "text-violet-100",
    dotClassName: "bg-violet-300",
    cardClassName: "border-violet-300/34 bg-violet-400/12 text-violet-50",
  };
}

function getCountryReactionBlockDescription(block: CountryReactionBlock) {
  if (block.tone === "primary") {
    return "해당 국가의 현재 반응이나 판단을 한 문장으로 정리했어요.";
  }

  if (block.tone === "evidence") {
    return "이 판단에 사용한 구체적인 근거를 요약했어요.";
  }

  if (block.tone === "warning") {
    return "해석할 때 조심해야 할 한계나 변수를 표시했어요.";
  }

  return `${block.label}에 해당하는 추가 맥락이에요.`;
}

function getIssueFeedStatusTitle(status: CountryIssueFeedStatus | undefined) {
  if (status?.kind === "not-found") return "아직 지원하지 않는 국가예요";
  if (status?.kind === "empty") return "아직 이슈가 없어요";
  if (status?.kind === "error") return "이슈를 불러오지 못했어요";
  return "이슈를 선택해 주세요";
}

function getIssueFeedStatusMessage(status: CountryIssueFeedStatus | undefined) {
  if (status?.kind === "not-found") {
    return "아직 이 국가의 이슈 데이터를 준비하지 못했어요. 다른 국가를 선택해 보세요.";
  }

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

  if (status === "READY" && fallbackType !== "EMPTY_FALLBACK") {
    return "empty";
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

function getBackgroundViewState(
  summaryGenerationState: IssueSummaryGenerationState | undefined,
  summaryStatus: IssueSummaryStatusData | null | undefined,
  hasBackgroundBlocks: boolean,
): BackgroundViewState {
  if (hasBackgroundBlocks) {
    return "display";
  }

  const status = summaryStatus?.status?.toUpperCase() ?? null;
  const fallbackType = summaryStatus?.fallbackType?.toUpperCase() ?? null;

  if (
    summaryGenerationState?.status === "loading" ||
    status === "PENDING" ||
    status === "PROCESSING"
  ) {
    return "loading";
  }

  if (
    fallbackType === "EMPTY_FALLBACK" ||
    status === "SKIPPED" ||
    (summaryStatus && summaryStatus.sourceArticleCount <= 0)
  ) {
    return "empty";
  }

  if (summaryGenerationState?.status === "failed" || status === "FAILED") {
    return "failed";
  }

  if (status === "READY") {
    return "empty";
  }

  return "loading";
}

function getBackgroundStateMessage(
  viewState: BackgroundViewState,
  summaryGenerationState: IssueSummaryGenerationState | undefined,
  summaryStatus: IssueSummaryStatusData | null | undefined,
) {
  if (viewState === "loading") {
    return "배경지식을 정리하고 있습니다.";
  }

  if (viewState === "empty") {
    if ((summaryStatus?.sourceArticleCount ?? 0) <= 0) {
      return "관련 기사 근거가 모이면 배경지식이 표시됩니다.";
    }

    return "표시할 수 있는 배경지식이 아직 없습니다.";
  }

  if (viewState === "failed") {
    return (
      summaryStatus?.failureMessage ??
      summaryGenerationState?.message ??
      "배경지식을 표시하지 못했습니다."
    );
  }

  return "";
}

function getPersonaDisplayName(persona: PersonaProfile | null) {
  return persona?.name.trim() || "현재 프로필";
}

function getPersonaMenuTypeLabel(persona: PersonaProfile) {
  return persona.perspectiveType === "COMPANY" ? "기업 관점" : "개인 관점";
}

function getPersonaMetaLabel(persona: PersonaProfile | null) {
  if (!persona) return "";
  return [
    getPersonaMenuTypeLabel(persona),
    persona.isDefault ? "기본 프로필" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const HIGHLIGHT_TOKEN_STOP_WORDS = new Set([
  "관련",
  "영향",
  "기록",
  "주의",
  "검토",
  "내용",
  "상황",
  "현재",
]);

function getHighlightKeywordTokens(keyword: string) {
  const normalized = keyword.replace(/[()[\]{}"'`]/g, " ").trim();
  if (!normalized.includes(" ")) {
    return [];
  }

  return normalized
    .split(/[\s,/._-]+/u)
    .map((token) => token.trim())
    .filter((token) => {
      const lowered = token.toLowerCase();
      return (
        token.length >= 2 &&
        !HIGHLIGHT_TOKEN_STOP_WORDS.has(lowered) &&
        !/^\d+$/.test(token)
      );
    })
    .flatMap((token) => {
      const numericDegree = token.match(/^(\d{2,3})도$/u)?.[1];
      return numericDegree ? [token, numericDegree] : [token];
    });
}

function getActiveHighlightKeywords(keywords: string[]) {
  const expandedKeywords = keywords.flatMap((keyword) => [
    keyword,
    ...getHighlightKeywordTokens(keyword),
  ]);
  const seen = new Set<string>();

  return expandedKeywords
    .map((keyword) => keyword.trim())
    .filter((keyword) => {
      if (keyword.length < 2) return false;
      const normalized = keyword.toLowerCase();
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    })
    .sort((left, right) => right.length - left.length);
}

function createHighlightMatcher(activeKeywords: string[]) {
  return new RegExp(`(${activeKeywords.map(escapeRegExp).join("|")})`, "gi");
}

function renderHighlightedText(
  value: string,
  keywords: string[],
  options?: { animateUnderline?: boolean; delayBaseMs?: number },
) {
  const activeKeywords = getActiveHighlightKeywords(keywords);

  if (activeKeywords.length === 0) return value;

  const matcher = createHighlightMatcher(activeKeywords);
  const normalizedKeywords = new Set(
    activeKeywords.map((keyword) => keyword.toLowerCase()),
  );

  return value.split(matcher).map((part, index) => {
    const isKeywordHighlighted = normalizedKeywords.has(part.toLowerCase());

    if (!isKeywordHighlighted) return part;

    const animationDelay =
      (options?.delayBaseMs ?? 0) + Math.floor(index / 2) * 180;

    return (
      <mark
        key={`${part}:${index}`}
        className={`summary-keyword-highlight ${
          options?.animateUnderline ? "summary-keyword-highlight--draw" : ""
        }`}
        style={
          options?.animateUnderline
            ? { animationDelay: `${animationDelay}ms` }
            : undefined
        }
      >
        <span className="summary-keyword-highlight__text">{part}</span>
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
    title: string;
    titleStatus?: { status?: string | null } | null;
  }[],
  requestedArticleIds: Set<string>,
) {
  articles
    .filter(
      (article) =>
        isRequestableArticleTitleTranslationStatus(
          article.titleStatus?.status,
          article.title,
        ) && !requestedArticleIds.has(article.id),
    )
    .forEach((article) => {
      requestedArticleIds.add(article.id);
      void requestArticleTitleTranslation(article.id).catch(() => {
        requestedArticleIds.delete(article.id);
      });
    });
}

function isPendingArticleTitleTranslationStatus(
  status: string | null | undefined,
) {
  const normalizedStatus = status?.trim().toUpperCase();
  return normalizedStatus === "PENDING" || normalizedStatus === "PROCESSING";
}

function containsHangul(value: string | null | undefined) {
  return /[\uAC00-\uD7A3]/u.test(value ?? "");
}

function isRequestableArticleTitleTranslationStatus(
  status: string | null | undefined,
  title: string | null | undefined,
) {
  const normalizedStatus = status?.trim().toUpperCase();
  if (normalizedStatus === "PENDING") return true;

  return (
    (normalizedStatus === "FAILED" || normalizedStatus === "SKIPPED") &&
    Boolean(title?.trim()) &&
    !containsHangul(title)
  );
}

function StageBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-cyan-100/24 bg-white/[0.09] px-3.5 py-1 text-xs font-bold text-cyan-50/88 shadow-[0_10px_22px_rgba(2,6,23,0.28)]">
      <span className="h-2 w-2 rounded-full bg-cyan-200/85 shadow-[0_0_12px_rgba(125,211,252,0.65)]" />
      {label}
    </span>
  );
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
  isRelatedCountryLinkViewOpen = false,
  countryReactionDetailRequest,
  issueFeedStatus,
  summaryGenerationState,
  onClose,
  onSubIssueSelect: _onSubIssueSelect,
  onArticleTitlesRefresh,
  onRelatedCountryLinkViewToggle,
  onRelatedCountryPerspectiveOpen,
}: CountryIssueRightPanelProps) {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const selectedDateTimeIso = useUiStore((state) => state.selectedDateTimeIso);
  const openLoginModal = useUiStore((state) => state.openLoginModal);
  const openMyPageModal = useUiStore((state) => state.openMyPageModal);
  const rightPanelScrollRequest = useUiStore(
    (state) => state.rightPanelScrollRequest,
  );
  const personaPreferenceVersion = useUiStore(
    (state) => state.personaPreferenceVersion,
  );
  const {
    personas,
    loading: personasLoading,
    refetch: refetchPersonas,
  } = usePersonas(isLoggedIn);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>(
    null,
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
  const isExtractiveFallbackSummary =
    selectedSummaryStatus?.fallbackType?.toUpperCase() ===
    "EXTRACTIVE_FALLBACK";
  const selectedIssueTitle = selectedSubIssue
    ? selectedSubIssue.title
    : (selectedIssue?.title ?? "");
  const selectedFreshnessMeta = getIssueFreshnessMeta(
    selectedSubIssue ?? selectedIssue ?? {},
    selectedDateTimeIso,
  );
  const summaryPreview = useMemo(
    () => getSummaryPreview(issueSummary),
    [issueSummary],
  );
  const summarySentences = summaryPreview.previewSentences;
  const hasDisplayableSummary =
    isDisplayableSummaryText(issueSummary) &&
    summarySentences.length > 0 &&
    (isExtractiveFallbackSummary ||
      !isThinGeneratedSummary(issueSummary, selectedIssueTitle));
  const summaryViewState = getSummaryViewState(
    summaryGenerationState,
    selectedSummaryStatus,
    hasDisplayableSummary,
  );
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
      keywords: selectedSubIssue?.keywords ?? selectedIssue.keywords ?? [],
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
  const backgroundViewState = getBackgroundViewState(
    summaryGenerationState,
    selectedSummaryStatus,
    backgroundKnowledgeBlocks.length > 0,
  );
  const backgroundStateMessage = getBackgroundStateMessage(
    backgroundViewState,
    summaryGenerationState,
    selectedSummaryStatus,
  );
  const defaultPersona = useMemo(
    () => personas.find((persona) => persona.isDefault) ?? personas[0] ?? null,
    [personas],
  );
  const selectedPersona = useMemo(
    () =>
      personas.find((persona) => persona.id === selectedPersonaId) ??
      defaultPersona,
    [defaultPersona, personas, selectedPersonaId],
  );
  const selectedPersonaName = getPersonaDisplayName(selectedPersona);

  const personalizedSummaryIssueId =
    selectedSubIssue?.id ?? selectedIssue?.id ?? null;
  const [personalizedSummaryState, setPersonalizedSummaryState] =
    useState<PersonalizedSummaryState>({
      status: "idle",
      content: null,
      highlightKeywords: [],
    });

  useEffect(() => {
    if (!isLoggedIn) {
      setSelectedPersonaId(null);
      return;
    }

    if (personas.length === 0) return;
    if (
      selectedPersonaId &&
      personas.some((persona) => persona.id === selectedPersonaId)
    ) {
      return;
    }

    setSelectedPersonaId(defaultPersona?.id ?? personas[0]?.id ?? null);
  }, [defaultPersona?.id, isLoggedIn, personas, selectedPersonaId]);

  useEffect(() => {
    if (!isLoggedIn) return;
    void refetchPersonas();
  }, [isLoggedIn, personaPreferenceVersion, refetchPersonas]);

  useEffect(() => {
    if (!personalizedSummaryIssueId || !isUuid(personalizedSummaryIssueId)) {
      setPersonalizedSummaryState({
        status: "fallback",
        content: null,
        highlightKeywords: [],
      });
      return;
    }

    if (!isLoggedIn) {
      setPersonalizedSummaryState({
        status: "login-required",
        content: null,
        highlightKeywords: [],
      });
      return;
    }

    let cancelled = false;
    setPersonalizedSummaryState({
      status: "loading",
      content: null,
      highlightKeywords: [],
    });

    fetchPersonalizedIssueSummary(
      personalizedSummaryIssueId,
      selectedPersona?.id ?? selectedPersonaId,
    )
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) {
          setPersonalizedSummaryState({
            status: "fallback",
            content: null,
            highlightKeywords: [],
          });
          return;
        }

        setPersonalizedSummaryState({
          status: "ready",
          content: response.data.content,
          highlightKeywords: response.data.highlightKeywords ?? [],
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
            highlightKeywords: [],
          });
          return;
        }

        if (code === "HTTP-404" && message.includes("온보딩")) {
          setPersonalizedSummaryState({
            status: "onboarding-required",
            content: null,
            highlightKeywords: [],
          });
          return;
        }

        setPersonalizedSummaryState({
          status: "fallback",
          content: null,
          highlightKeywords: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    isLoggedIn,
    personaPreferenceVersion,
    personalizedSummaryIssueId,
    selectedPersona?.id,
    selectedPersonaId,
  ]);

  const displayedPersonalizedImpact = useMemo(() => {
    if (
      personalizedSummaryState.status === "ready" &&
      personalizedSummaryState.content
    ) {
      return personalizedSummaryState.content;
    }

    return "";
  }, [personalizedSummaryState]);

  const selectedIssueRank = selectedIssue
    ? issues.findIndex((issue) => issue.id === selectedIssue.id) + 1
    : 0;
  const selectedIssueDisplayTitle = selectedIssue?.title.trim() || "메인이슈";
  const issueModeRankOrdinalLabel =
    selectedIssueRank > 0 ? `${selectedIssueRank}번째` : null;
  const issueModeRankBadgeLabel =
    selectedIssueRank > 0 ? `TOP${selectedIssueRank} 이슈` : "TOP N 이슈";

  const [isArticleListOpen, setIsArticleListOpen] = useState(false);
  const [isRelatedVideoListOpen, setIsRelatedVideoListOpen] = useState(false);
  const [isCountryReactionListOpen, setIsCountryReactionListOpen] =
    useState(false);
  const [expandedRelatedCountryIso, setExpandedRelatedCountryIso] = useState<
    string | null
  >(null);
  const [isSummaryDetailOpen, setIsSummaryDetailOpen] = useState(false);
  const [summaryCardHeight, setSummaryCardHeight] = useState<number | null>(
    null,
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [flippedBackgroundBlockKeys, setFlippedBackgroundBlockKeys] = useState<
    string[]
  >([]);
  const relatedVideoScrollRef = useRef<HTMLDivElement | null>(null);
  const summarySectionRef = useRef<HTMLDivElement | null>(null);
  const backgroundSectionRef = useRef<HTMLDivElement | null>(null);
  const personalizedSectionRef = useRef<HTMLDivElement | null>(null);
  const mainContentScrollRef = useRef<HTMLDivElement | null>(null);
  const countryReactionResultRef = useRef<HTMLElement | null>(null);
  const handledCountryReactionDetailRequestIdRef = useRef<number | null>(null);
  const pendingCountryReactionScrollRequestIdRef = useRef<number | null>(null);
  const summaryCardPointerRef = useRef<TextFlipPointerState | null>(null);
  const summaryFrontFaceRef = useRef<HTMLDivElement | null>(null);
  const summaryBackFaceRef = useRef<HTMLDivElement | null>(null);
  const requestedArticleTitleTranslationIdsRef = useRef(new Set<string>());
  const [relatedVideoState, setRelatedVideoState] = useState<RelatedVideoState>(
    {
      status: "idle",
      videos: [],
      errorMessage: null,
    },
  );
  const [countryReactionState, setCountryReactionState] =
    useState<CountryReactionState>({
      selectedCountryIso: null,
      entries: {},
    });
  const [countryReactionQuery, setCountryReactionQuery] = useState("");
  const [perspectiveSearchCountries, setPerspectiveSearchCountries] = useState<
    CountryPerspectiveSearchCountry[]
  >([]);
  const [
    perspectiveSearchCountriesStatus,
    setPerspectiveSearchCountriesStatus,
  ] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [isPersonaMenuOpen, setIsPersonaMenuOpen] = useState(false);
  const panelSectionClassName =
    "rounded-[1.15rem] bg-white/[0.04] p-5 shadow-[0_16px_40px_rgba(2,6,23,0.12)]";
  const sectionLabelClassName =
    "text-cyan-50 text-sm font-bold uppercase tracking-[0.14em]";
  const actionButtonClassName =
    "border-border/80 bg-background/20 text-foreground shadow-none transition-colors hover:bg-background/35 hover:text-foreground";
  const stateBoxClassName =
    "rounded-xl border border-indigo-200/25 bg-background/15 px-3 py-4";
  const inlineLoadingBoxClassName =
    "text-muted-foreground mt-3 flex items-center gap-2 rounded-xl border border-indigo-200/15 bg-background/20 px-3 py-3 text-sm";
  const backgroundStateBoxClassName = `${inlineLoadingBoxClassName} min-h-[228px] justify-center`;
  const flipSceneClassName = "[perspective:1400px]";
  const flipCardBaseClassName =
    "relative grid transition-transform duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] motion-reduce:transition-none";
  const summaryFlipHeightClassName =
    "relative overflow-hidden transition-[height] duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";
  const summaryFlipCardBaseClassName =
    "relative h-full transition-transform duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] motion-reduce:transition-none";
  const summaryFlipFaceClassName =
    "absolute inset-x-0 top-0 rounded-xl border border-indigo-200/15 bg-background/18 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] [backface-visibility:hidden]";
  const summaryFlipBackFaceClassName =
    "absolute inset-x-0 top-0 rounded-xl border border-indigo-200/15 bg-background/20 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] [backface-visibility:hidden] [transform:rotateY(180deg)]";
  const flipInteractiveBackFaceClassName =
    "absolute inset-0 overflow-hidden rounded-xl border border-indigo-200/15 bg-background/20 px-3.5 py-3 shadow-[0_14px_32px_rgba(2,6,23,0.24),inset_0_1px_0_rgba(255,255,255,0.04)] [backface-visibility:hidden] [transform:rotateY(180deg)]";
  const flipFrontHitAreaClassName =
    "rounded-xl text-left [backface-visibility:hidden]";
  const flipFrontSurfaceClassName =
    "pointer-events-none absolute inset-0 overflow-hidden rounded-xl border border-indigo-200/15 bg-background/18 px-3.5 py-3 shadow-[0_14px_32px_rgba(2,6,23,0.22),inset_0_1px_0_rgba(255,255,255,0.04)] transition-[background-color,border-color,box-shadow,transform] duration-300 group-hover:border-cyan-100/25 group-hover:bg-background/30 group-hover:shadow-[0_24px_54px_rgba(2,6,23,0.46),0_0_0_1px_rgba(125,211,252,0.10),inset_0_1px_0_rgba(255,255,255,0.08)] group-hover:[transform:translateY(-3px)_rotateY(-9deg)_scale(1.012)] motion-reduce:transition-none motion-reduce:group-hover:transform-none";
  const flipBackHoverClassName =
    "cursor-pointer transition-[background-color,border-color,box-shadow] duration-300 hover:border-cyan-100/25 hover:bg-background/30 hover:shadow-[0_22px_48px_rgba(2,6,23,0.42),0_0_0_1px_rgba(125,211,252,0.10)]";
  const normalizedCountryIso2 =
    normalizeCountryIso2(countryIso2 ?? countryCode)?.toLowerCase() ?? null;
  const flagIconUrl = normalizedCountryIso2
    ? `/api/flags/${normalizedCountryIso2}.png?size=icon`
    : null;
  const summaryCardMeasureKey = useMemo(
    () =>
      [
        summarySentences.join("\u001F"),
        summaryPreview.fullSentences.join("\u001F"),
        summaryKeywordBadges.join("\u001F"),
      ].join("\u001E"),
    [summaryKeywordBadges, summaryPreview.fullSentences, summarySentences],
  );

  useLayoutEffect(() => {
    if (isArticleListOpen) {
      setSummaryCardHeight(null);
      return;
    }

    if (summaryViewState !== "display") {
      setSummaryCardHeight(null);
      return;
    }

    const activeFace = isSummaryDetailOpen
      ? summaryBackFaceRef.current
      : summaryFrontFaceRef.current;

    if (!activeFace) return;

    const measure = () => {
      const nextHeight = Math.ceil(activeFace.getBoundingClientRect().height);
      setSummaryCardHeight((currentHeight) =>
        currentHeight === nextHeight ? currentHeight : nextHeight,
      );
    };

    measure();
    window.addEventListener("resize", measure);

    if (typeof ResizeObserver === "undefined") {
      return () => {
        window.removeEventListener("resize", measure);
      };
    }

    const observer = new ResizeObserver(measure);
    observer.observe(activeFace);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [
    isArticleListOpen,
    isSummaryDetailOpen,
    summaryCardMeasureKey,
    summaryViewState,
  ]);

  useEffect(() => {
    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(false);
    setIsCountryReactionListOpen(false);
    setIsSummaryDetailOpen(false);
    setIsPersonaMenuOpen(false);
    setFlippedBackgroundBlockKeys([]);
    setExpandedRelatedCountryIso(null);
    setSelectedVideoId(null);
    setRelatedVideoState({
      status: "idle",
      videos: [],
      errorMessage: null,
    });
    setCountryReactionState({
      selectedCountryIso: null,
      entries: {},
    });
    setCountryReactionQuery("");
  }, [selectedIssueId, selectedSubIssueId]);

  useEffect(() => {
    if (!selectedIssue || perspectiveSearchCountriesStatus !== "idle") {
      return;
    }

    setPerspectiveSearchCountriesStatus("loading");

    getCountryPerspectiveSearchCountriesFromApi()
      .then((response) => {
        if (!response.success || !response.data) {
          setPerspectiveSearchCountriesStatus("error");
          return;
        }

        setPerspectiveSearchCountries(response.data);
        setPerspectiveSearchCountriesStatus("ready");
      })
      .catch(() => {
        setPerspectiveSearchCountriesStatus("error");
      });
  }, [perspectiveSearchCountriesStatus, selectedIssue]);

  useEffect(() => {
    if (!rightPanelScrollRequest || !selectedIssue) {
      return;
    }

    const targetRef =
      rightPanelScrollRequest.target === "background"
        ? backgroundSectionRef
        : rightPanelScrollRequest.target === "personalized"
          ? personalizedSectionRef
          : summarySectionRef;

    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(false);
    setIsCountryReactionListOpen(false);

    const frameId = window.requestAnimationFrame(() => {
      targetRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [rightPanelScrollRequest, selectedIssue]);

  const articleTitleTranslationStatusKey = useMemo(
    () =>
      selectedSummaryArticles
        .map(
          (article) =>
            `${article.id}:${article.titleStatus?.status?.toUpperCase() ?? ""}`,
        )
        .join("|"),
    [selectedSummaryArticles],
  );
  const hasPendingArticleTitleTranslations = useMemo(
    () =>
      selectedSummaryArticles.some(
        (article) =>
          isPendingArticleTitleTranslationStatus(article.titleStatus?.status) ||
          isRequestableArticleTitleTranslationStatus(
            article.titleStatus?.status,
            article.title,
          ),
      ),
    [selectedSummaryArticles],
  );
  useEffect(() => {
    if (!hasPendingArticleTitleTranslations) {
      return;
    }

    requestPendingArticleTitleTranslations(
      selectedSummaryArticles,
      requestedArticleTitleTranslationIdsRef.current,
    );
  }, [
    articleTitleTranslationStatusKey,
    hasPendingArticleTitleTranslations,
    selectedSummaryArticles,
  ]);
  const handleArticleListOpen = useCallback(() => {
    setIsArticleListOpen(true);
    setIsRelatedVideoListOpen(false);
    setIsCountryReactionListOpen(false);
    requestPendingArticleTitleTranslations(
      selectedSummaryArticles,
      requestedArticleTitleTranslationIdsRef.current,
    );
    onArticleTitlesRefresh?.();
  }, [onArticleTitlesRefresh, selectedSummaryArticles]);

  useEffect(() => {
    if (!hasPendingArticleTitleTranslations || !onArticleTitlesRefresh) {
      return;
    }

    let attempts = 0;
    const intervalId = window.setInterval(() => {
      attempts += 1;
      onArticleTitlesRefresh();

      if (attempts >= ARTICLE_TITLE_TRANSLATION_POLL_MAX_ATTEMPTS) {
        window.clearInterval(intervalId);
      }
    }, ARTICLE_TITLE_TRANSLATION_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    articleTitleTranslationStatusKey,
    hasPendingArticleTitleTranslations,
    onArticleTitlesRefresh,
  ]);

  const handlePersonaSelectChange = (personaId: string) => {
    setSelectedPersonaId(personaId || null);
    setIsPersonaMenuOpen(false);
  };

  const handleProfileManagementOpen = () => {
    setIsPersonaMenuOpen(false);
    openMyPageModal();
  };

  const selectedVideo = useMemo(
    () =>
      relatedVideoState.videos.find(
        (video) => video.videoId === selectedVideoId,
      ) ??
      relatedVideoState.videos[0] ??
      null,
    [relatedVideoState.videos, selectedVideoId],
  );
  const countryReactionCountries = useMemo(() => {
    return perspectiveSearchCountries;
  }, [perspectiveSearchCountries]);
  const filteredCountryReactionCountries = useMemo(() => {
    const query = countryReactionQuery.trim().toLowerCase();
    if (!query) return countryReactionCountries;

    return countryReactionCountries.filter((country) => {
      const haystack = [
        country.countryCode,
        country.iso2,
        country.name,
        country.nameEn,
        country.searchLang,
        country.braveCountryCode ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [countryReactionCountries, countryReactionQuery]);
  const selectedReactionCountry = useMemo(
    () =>
      countryReactionState.selectedCountryIso
        ? (countryReactionCountries.find(
            (country) =>
              country.countryCode === countryReactionState.selectedCountryIso,
          ) ?? null)
        : null,
    [countryReactionCountries, countryReactionState.selectedCountryIso],
  );
  const selectedCountryReactionEntry = selectedReactionCountry?.countryCode
    ? countryReactionState.entries[selectedReactionCountry.countryCode]
    : null;
  const selectedCountryReactionStatus =
    selectedCountryReactionEntry?.status ?? null;
  const selectedCountryReactionBlocks = useMemo(
    () =>
      selectedCountryReactionEntry?.answerSections.length
        ? selectedCountryReactionEntry.answerSections
        : parseCountryReactionBlocks(selectedCountryReactionEntry?.answer),
    [
      selectedCountryReactionEntry?.answer,
      selectedCountryReactionEntry?.answerSections,
    ],
  );
  const scrollCountryReactionResultIntoView = useCallback((behavior: ScrollBehavior) => {
    const container = mainContentScrollRef.current;
    const target = countryReactionResultRef.current;

    if (!target) return;

    if (!container) {
      target.scrollIntoView({
        behavior,
        block: "start",
      });
      return;
    }

    const top = target.offsetTop - 12;

    container.scrollTo({
      top: Math.max(0, top),
      behavior,
    });
  }, []);
  const scheduleCountryReactionResultScroll = useCallback(() => {
    let secondFrameId: number | null = null;
    const firstFrameId = window.requestAnimationFrame(() => {
      scrollCountryReactionResultIntoView("smooth");
      secondFrameId = window.requestAnimationFrame(() => {
        scrollCountryReactionResultIntoView("auto");
      });
    });
    const timeoutIds = [90, 220, 420].map((delay) =>
      window.setTimeout(() => {
        scrollCountryReactionResultIntoView("auto");
      }, delay),
    );

    return () => {
      window.cancelAnimationFrame(firstFrameId);
      if (secondFrameId !== null) {
        window.cancelAnimationFrame(secondFrameId);
      }
      timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, [scrollCountryReactionResultIntoView]);

  useEffect(() => {
    if (!countryReactionDetailRequest || !selectedReactionCountry) {
      return;
    }

    if (
      pendingCountryReactionScrollRequestIdRef.current !==
      countryReactionDetailRequest.id
    ) {
      return;
    }

    const requestedIso = countryReactionDetailRequest.countryIso
      .trim()
      .toUpperCase();
    const requestedIso2 = normalizeCountryIso2(requestedIso);
    const selectedCountryCode = selectedReactionCountry.countryCode
      .trim()
      .toUpperCase();
    const selectedIso2 = normalizeCountryIso2(selectedReactionCountry.iso2);
    const isRequestedCountrySelected =
      selectedCountryCode === requestedIso ||
      (requestedIso2 !== null && selectedIso2 === requestedIso2);

    if (!isRequestedCountrySelected) {
      return;
    }

    const cleanupScroll = scheduleCountryReactionResultScroll();
    if (
      selectedCountryReactionStatus &&
      selectedCountryReactionStatus !== "loading"
    ) {
      pendingCountryReactionScrollRequestIdRef.current = null;
    }

    return cleanupScroll;
  }, [
    countryReactionDetailRequest,
    scheduleCountryReactionResultScroll,
    selectedReactionCountry,
    selectedCountryReactionStatus,
  ]);

  const handleRelatedVideoOpen = async () => {
    if (!selectedIssue) return;

    setIsArticleListOpen(false);
    setIsCountryReactionListOpen(false);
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

  const handleCountryReactionOpen = () => {
    if (!selectedIssue) return;

    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(false);
    setIsCountryReactionListOpen((open) => !open);
  };

  const handleCountryReactionSelect = useCallback(
    async (country: CountryPerspectiveSearchCountry) => {
      if (!selectedIssue) return;

      const cachedEntry = countryReactionState.entries[country.countryCode];
      setCountryReactionState((state) => ({
        ...state,
        selectedCountryIso: country.countryCode,
      }));
      setIsCountryReactionListOpen(false);

      if (
        cachedEntry?.status === "ready" ||
        cachedEntry?.status === "loading"
      ) {
        return;
      }

      setCountryReactionState((state) => ({
        selectedCountryIso: country.countryCode,
        entries: {
          ...state.entries,
          [country.countryCode]: {
            status: "loading",
            answer: null,
            answerSections: [],
            sources: [],
            errorMessage: null,
          },
        },
      }));

      const targetTitle = selectedSubIssue?.title ?? selectedIssue.title;

      try {
        const response = await answerIssueQuestion({
          countryCode,
          issueId: selectedIssue.id,
          issueTitle: selectedIssue.title,
          subIssueId: selectedSubIssue?.id ?? null,
          subIssueTitle: selectedSubIssue?.title ?? null,
          targetCountryCode: country.countryCode,
          targetCountryName: country.name,
          question: `${targetTitle}에 대해 ${country.name}에서는 어떻게 보는지 궁금해`,
          asOf: selectedDateTimeIso,
        });

        const responseData = response.data;

        if (!response.success || !responseData?.answer?.trim()) {
          setCountryReactionState((state) => ({
            selectedCountryIso: country.countryCode,
            entries: {
              ...state.entries,
              [country.countryCode]: {
                status: "empty",
                answer: null,
                answerSections: [],
                sources: [],
                errorMessage: null,
              },
            },
          }));
          return;
        }

        setCountryReactionState((state) => ({
          selectedCountryIso: country.countryCode,
          entries: {
            ...state.entries,
            [country.countryCode]: {
              status: "ready",
              answer: responseData.answer.trim(),
              answerSections: normalizeCountryReactionBlocks(
                responseData.answerSections,
              ),
              sources: responseData.sources
                .filter((source) => source.url)
                .slice(0, 3),
              errorMessage: null,
            },
          },
        }));
      } catch (error) {
        setCountryReactionState((state) => ({
          selectedCountryIso: country.countryCode,
          entries: {
            ...state.entries,
            [country.countryCode]: {
              status: "error",
              answer: null,
              answerSections: [],
              sources: [],
              errorMessage:
                error instanceof Error
                  ? error.message
                  : "국가별 반응을 불러오지 못했습니다.",
            },
          },
        }));
      }
    },
    [
      countryCode,
      countryReactionState.entries,
      selectedDateTimeIso,
      selectedIssue,
      selectedSubIssue?.id,
      selectedSubIssue?.title,
    ],
  );

  useEffect(() => {
    if (!countryReactionDetailRequest || !selectedIssue) {
      return;
    }

    if (
      handledCountryReactionDetailRequestIdRef.current ===
      countryReactionDetailRequest.id
    ) {
      return;
    }

    const requestedIso = countryReactionDetailRequest.countryIso
      .trim()
      .toUpperCase();
    const requestedIso2 = normalizeCountryIso2(requestedIso);
    const targetCountry = countryReactionCountries.find((country) => {
      const countryCodeIso = country.countryCode.trim().toUpperCase();
      const countryIso2 = normalizeCountryIso2(country.iso2);

      return (
        countryCodeIso === requestedIso ||
        (requestedIso2 !== null && countryIso2 === requestedIso2)
      );
    });

    if (!targetCountry) {
      if (
        perspectiveSearchCountriesStatus === "idle" ||
        perspectiveSearchCountriesStatus === "loading"
      ) {
        return;
      }

      handledCountryReactionDetailRequestIdRef.current =
        countryReactionDetailRequest.id;
      pendingCountryReactionScrollRequestIdRef.current = null;
      setIsArticleListOpen(false);
      setIsRelatedVideoListOpen(false);
      setCountryReactionQuery("");
      setIsCountryReactionListOpen(true);
      return;
    }

    handledCountryReactionDetailRequestIdRef.current =
      countryReactionDetailRequest.id;
    pendingCountryReactionScrollRequestIdRef.current =
      countryReactionDetailRequest.id;
    setIsArticleListOpen(false);
    setIsRelatedVideoListOpen(false);
    setCountryReactionQuery("");
    void handleCountryReactionSelect(targetCountry);
  }, [
    countryReactionCountries,
    countryReactionDetailRequest,
    handleCountryReactionSelect,
    perspectiveSearchCountriesStatus,
    selectedIssue,
  ]);

  const handleRelatedCountryCardOpen = useCallback(
    (country: RelatedCountryInfo) => {
      setExpandedRelatedCountryIso(country.iso);
      onRelatedCountryPerspectiveOpen?.(country.iso);
    },
    [onRelatedCountryPerspectiveOpen],
  );

  const handleSummaryCardPointerDown = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    if (!summaryPreview.hasMore || event.button !== 0) return;

    summaryCardPointerRef.current = {
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  };

  const handleSummaryCardPointerMove = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const pointer = summaryCardPointerRef.current;
    if (!pointer) return;

    const distanceX = Math.abs(event.clientX - pointer.x);
    const distanceY = Math.abs(event.clientY - pointer.y);
    if (distanceX > 6 || distanceY > 6) {
      pointer.moved = true;
    }
  };

  const handleSummaryCardClick = () => {
    if (!summaryPreview.hasMore) return;

    const pointer = summaryCardPointerRef.current;
    summaryCardPointerRef.current = null;

    if (pointer?.moved) return;
    if (window.getSelection()?.toString().trim()) return;

    setIsSummaryDetailOpen((isOpen) => !isOpen);
  };

  return (
    <aside
      data-globe-right-panel="issue"
      className="absolute bottom-6 right-6 top-6 z-40 hidden flex-col overflow-hidden rounded-[1.5rem] border border-indigo-200/15 bg-[rgb(15_23_42/0.92)] p-5 shadow-[0_24px_70px_rgba(2,6,23,0.36)] ring-1 ring-white/5 lg:flex"
      style={{ width: surfaceWidth.rightInspector }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="relative mb-4 flex items-start justify-between gap-3 overflow-hidden border-b border-indigo-200/30 pb-4">
        <div className="relative z-10 pl-2.5">
          <div className="flex items-center gap-4">
            <h3 className="text-xl font-semibold leading-7 text-foreground">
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
        </div>
        <Button
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          variant="ghost"
          size="icon-sm"
          className="relative z-10 rounded-full border border-indigo-200/30 bg-card/55 text-muted-foreground transition-colors hover:bg-card/75 hover:text-foreground"
          aria-label="상세 패널 닫기"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {selectedSubIssue ? (
        <div className="mb-4 flex min-w-0 items-center gap-2 text-xs leading-5">
          <span className="min-w-0 truncate font-semibold text-foreground">
            {selectedIssueDisplayTitle}
          </span>
          <span className="shrink-0 text-muted-foreground/45">-</span>
          <span className="shrink-0 font-medium text-muted-foreground">
            서브이슈
          </span>
        </div>
      ) : (
        <div className="mb-4 flex items-center gap-2 text-xs leading-5">
          <span className="text-xs font-medium text-muted-foreground">
            {countryName} 내 현지 뉴스들을 기준으로{" "}
            {issueModeRankOrdinalLabel ? (
              <>
                <span className="font-bold text-cyan-50">
                  {issueModeRankOrdinalLabel}
                </span>
                로 뜨거운 이슈예요
              </>
            ) : (
              "뜨거운 이슈예요"
            )}
          </span>
          <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-cyan-200/25 bg-cyan-300/10 px-2.5 text-[11px] font-bold tracking-[0.08em] text-cyan-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            {issueModeRankBadgeLabel}
          </span>
        </div>
      )}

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
              className={`shrink-0 ${actionButtonClassName}`}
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
              <div className={`${stateBoxClassName} py-8 text-center`}>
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
              className={`shrink-0 ${actionButtonClassName}`}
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
              <div
                className={`${stateBoxClassName} flex min-h-60 items-center justify-center`}
              >
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  관련 영상을 찾고 있습니다.
                </div>
              </div>
            ) : relatedVideoState.status === "error" ? (
              <div className="rounded-xl border border-rose-300/35 bg-background/15 px-4 py-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  관련 영상을 불러오지 못했습니다.
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {relatedVideoState.errorMessage}
                </p>
              </div>
            ) : relatedVideoState.status === "empty" ? (
              <div className={`${stateBoxClassName} py-8 text-center`}>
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-white/78 transition-colors hover:bg-white/10 hover:text-white"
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
        <div
          className={`${stateBoxClassName} text-sm leading-relaxed text-muted-foreground`}
        >
          <p className="font-semibold text-foreground">
            {getIssueFeedStatusTitle(issueFeedStatus)}
          </p>
          <p className="mt-2">{getIssueFeedStatusMessage(issueFeedStatus)}</p>
          {issueFeedStatus?.code && issueFeedStatus.kind !== "not-found" ? (
            <p className="mt-3 inline-flex rounded-md border border-indigo-200/25 bg-background/25 px-2 py-1 font-mono text-xs text-muted-foreground">
              {issueFeedStatus.code}
            </p>
          ) : null}
        </div>
      ) : (
        <div
          ref={mainContentScrollRef}
          className="relative min-h-0 flex-1 space-y-3 overflow-y-auto pb-64 pr-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div ref={summarySectionRef} className={panelSectionClassName}>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <h4 className="min-w-0 flex-[0_1_auto] text-lg font-semibold leading-7 text-foreground">
                {selectedSubIssue
                  ? selectedSubIssue.title
                  : selectedIssue.title}
              </h4>
              {selectedFreshnessMeta.label ? (
                <span
                  title={selectedFreshnessMeta.title ?? undefined}
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none ${
                    selectedFreshnessMeta.isNew
                      ? "border-teal-200/55 bg-teal-300/12 text-teal-100 shadow-[0_0_16px_rgba(94,234,212,0.18)] tracking-[0.08em]"
                      : "border-indigo-100/18 bg-background/25 text-muted-foreground"
                  }`}
                >
                  {selectedFreshnessMeta.label}
                </span>
              ) : null}
            </div>
            <div className="mt-4 space-y-4">
              {summaryViewState === "display" ? (
                <>
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-cyan-50">
                        <Newspaper className="h-4 w-4" />
                        {isSummaryDetailOpen ? "전체 요약" : "핵심 요약"}
                      </div>
                      {summaryPreview.hasMore ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-expanded={isSummaryDetailOpen}
                          onClick={() =>
                            setIsSummaryDetailOpen((isOpen) => !isOpen)
                          }
                          className="border-cyan-100/20 bg-cyan-300/10 text-xs font-semibold text-cyan-50 shadow-none transition-colors hover:bg-cyan-300/20 hover:text-cyan-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {isSummaryDetailOpen
                            ? "핵심 요약으로"
                            : "이슈 상세보기"}
                        </Button>
                      ) : null}
                    </div>
                    <div className={flipSceneClassName}>
                      <div
                        className={summaryFlipHeightClassName}
                        style={
                          summaryCardHeight
                            ? { height: summaryCardHeight }
                            : { minHeight: 96 }
                        }
                      >
                        <div
                          className={`${summaryFlipCardBaseClassName} ${
                            isSummaryDetailOpen
                              ? "[transform:rotateY(180deg)]"
                              : ""
                          }`}
                        >
                          <div
                            ref={summaryFrontFaceRef}
                            onClick={handleSummaryCardClick}
                            onPointerCancel={() => {
                              summaryCardPointerRef.current = null;
                            }}
                            onPointerDown={handleSummaryCardPointerDown}
                            onPointerMove={handleSummaryCardPointerMove}
                            className={`${summaryFlipFaceClassName} ${
                              isSummaryDetailOpen ? "pointer-events-none" : ""
                            } ${
                              summaryPreview.hasMore ? "cursor-pointer" : ""
                            }`}
                          >
                            <div className="space-y-2">
                              {summarySentences.map((sentence, index) => (
                                <div
                                  key={`${sentence}:${index}`}
                                  className="flex gap-3"
                                >
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-cyan-100/25 bg-cyan-300/10 text-[11px] font-semibold text-cyan-100">
                                    {index + 1}
                                  </span>
                                  <p className="text-sm leading-6 text-muted-foreground">
                                    {renderHighlightedText(
                                      sentence,
                                      summaryKeywordBadges,
                                      {
                                        animateUnderline: true,
                                        delayBaseMs: 650 + index * 260,
                                      },
                                    )}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div
                            ref={summaryBackFaceRef}
                            onClick={handleSummaryCardClick}
                            onPointerCancel={() => {
                              summaryCardPointerRef.current = null;
                            }}
                            onPointerDown={handleSummaryCardPointerDown}
                            onPointerMove={handleSummaryCardPointerMove}
                            className={`${summaryFlipBackFaceClassName} ${
                              isSummaryDetailOpen ? "" : "pointer-events-none"
                            } ${
                              summaryPreview.hasMore ? "cursor-pointer" : ""
                            }`}
                          >
                            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-100/85">
                              <FileText className="h-3.5 w-3.5" />
                              상세 요약
                            </div>
                            <div className="mt-2 space-y-2 pr-1">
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
                        </div>
                      </div>
                    </div>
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
                <div className={stateBoxClassName}>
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
            <div className="mt-4 flex justify-end gap-2">
              <Button
                onClick={handleRelatedVideoOpen}
                variant="outline"
                size="sm"
                className={actionButtonClassName}
              >
                <PlayCircle className="h-4 w-4" />
                관련영상 보기
              </Button>
              <Button
                onClick={handleArticleListOpen}
                variant="outline"
                size="sm"
                className={actionButtonClassName}
              >
                기사목록 보기
              </Button>
            </div>
          </div>

          {!selectedSubIssue && (
            <div ref={backgroundSectionRef} className={panelSectionClassName}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={sectionLabelClassName}>배경지식</p>
              </div>
              {backgroundKnowledgeBlocks.length === 0 ? (
                <div className={backgroundStateBoxClassName}>
                  {backgroundViewState === "loading" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  <span>{backgroundStateMessage}</span>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  {backgroundKnowledgeBlocks.map((block, index) => {
                    const blockKey = `${block.stage ?? "none"}:${block.title ?? ""}:${index}`;
                    const isFlipped =
                      flippedBackgroundBlockKeys.includes(blockKey);
                    const blockTitle =
                      block.title ?? block.stage ?? `배경지식 ${index + 1}`;
                    const stageLabel =
                      block.stage?.replace("현재 상황", "현재상황") ??
                      `요약 ${index + 1}`;

                    return (
                      <div
                        key={blockKey}
                        className={`${flipSceneClassName} transition-[min-height] duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isFlipped ? "min-h-[150px]" : "min-h-[68px]"
                        }`}
                      >
                        <div
                          className={`${flipCardBaseClassName} ${
                            isFlipped
                              ? "min-h-[150px] [transform:rotateY(180deg)]"
                              : "min-h-[68px]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setFlippedBackgroundBlockKeys((keys) =>
                                toggleStringValue(keys, blockKey),
                              )
                            }
                            aria-expanded={isFlipped}
                            tabIndex={isFlipped ? -1 : 0}
                            className={`absolute inset-0 ${flipFrontHitAreaClassName} ${
                              isFlipped
                                ? "pointer-events-none z-0"
                                : "pointer-events-auto z-10"
                            } group w-full`}
                          >
                            <span
                              className={`${flipFrontSurfaceClassName} flex items-center gap-4 pr-5`}
                            >
                              <StageBadge label={stageLabel} />
                              <span
                                aria-hidden="true"
                                className="h-px w-10 shrink-0 bg-gradient-to-r from-cyan-100/55 via-cyan-100/28 to-transparent"
                              />
                              <span className="min-w-0 flex-1 text-sm font-semibold text-foreground line-clamp-2">
                                {blockTitle}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFlippedBackgroundBlockKeys((keys) =>
                                toggleStringValue(keys, blockKey),
                              )
                            }
                            aria-expanded={isFlipped}
                            tabIndex={isFlipped ? 0 : -1}
                            className={`${flipInteractiveBackFaceClassName} ${
                              isFlipped
                                ? "pointer-events-auto z-10"
                                : "pointer-events-none z-0"
                            } ${flipBackHoverClassName} flex w-full flex-col items-start justify-start text-left`}
                          >
                            <div className="space-y-2">
                              <StageBadge label={stageLabel} />
                              <span className="block text-sm font-semibold text-foreground">
                                {blockTitle}
                              </span>
                            </div>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                              {block.body.trim() ||
                                "상세 배경지식을 정리하고 있습니다."}
                            </p>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div ref={personalizedSectionRef} className={panelSectionClassName}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className={sectionLabelClassName}>
                  {selectedSubIssue ? "국가 간 연관관계" : "이슈와 연관 국가"}
                </p>
                {relatedCountries.length > 0 ? (
                  <span className="rounded-full border border-border/70 bg-background/25 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {relatedCountries.length}개
                  </span>
                ) : null}
              </div>
              {relatedCountries.length > 0 && onRelatedCountryLinkViewToggle ? (
                <Button
                  type="button"
                  onClick={onRelatedCountryLinkViewToggle}
                  variant="outline"
                  size="sm"
                  aria-pressed={isRelatedCountryLinkViewOpen}
                  className={`h-8 shrink-0 px-3 text-xs ${actionButtonClassName} ${
                    isRelatedCountryLinkViewOpen
                      ? "border-cyan-100/32 bg-cyan-300/12 text-cyan-50"
                      : ""
                  }`}
                >
                  <Network className="h-3.5 w-3.5" />
                  {isRelatedCountryLinkViewOpen ? "연결 숨기기" : "연결 보기"}
                </Button>
              ) : null}
            </div>
            {relatedCountries.length === 0 ? (
              relatedCountryGenerationState?.status === "loading" ? (
                <div className={inlineLoadingBoxClassName}>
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
                {relatedCountries.map((country) => {
                  const flagIconUrl = getCountryFlagIconUrl(country.iso);
                  const countryTone = getRelatedCountryLinkTone(country);
                  const countryToneMeta =
                    getRelatedCountryToneMeta(countryTone);
                  const evidenceLabel = getRelatedCountryEvidenceLabel(
                    country,
                    relatedCountryGenerationState,
                  );
                  const isExpanded = expandedRelatedCountryIso === country.iso;
                  const previewText =
                    country.description?.trim() || country.role?.trim() || "";
                  const relatedSources = (country.articles ?? []).filter(
                    (article) => article.url,
                  );

                  return (
                    <div
                      key={country.iso}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleRelatedCountryCardOpen(country)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        handleRelatedCountryCardOpen(country);
                      }}
                      aria-expanded={isExpanded}
                      className={`group rounded-xl border border-indigo-200/15 bg-background/18 text-left shadow-[0_14px_32px_rgba(2,6,23,0.22),inset_0_1px_0_rgba(255,255,255,0.04)] transition-[background-color,border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-cyan-100/25 hover:bg-background/30 hover:shadow-[0_22px_48px_rgba(2,6,23,0.42),0_0_0_1px_rgba(125,211,252,0.10)] ${
                        isExpanded ? "px-4 py-4" : "px-3.5 py-2.5"
                      }`}
                    >
                      <div
                        className={`flex gap-3 ${
                          isExpanded
                            ? "items-start"
                            : "min-h-[58px] items-center"
                        }`}
                      >
                        {flagIconUrl ? (
                          <img
                            alt=""
                            aria-hidden="true"
                            className={`shrink-0 rounded-[2px] object-cover ring-1 ring-white/15 ${
                              isExpanded ? "mt-1 h-5 w-7" : "h-4 w-5"
                            }`}
                            draggable={false}
                            src={flagIconUrl}
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate font-semibold text-foreground ${
                              isExpanded ? "text-base" : "text-sm"
                            }`}
                          >
                            {country.name}
                          </span>
                          {isExpanded && previewText ? (
                            <span className="mt-2 block break-words text-sm font-medium leading-6 text-muted-foreground">
                              {previewText}
                            </span>
                          ) : null}
                          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold">
                            <span className="truncate text-cyan-100/62">
                              {evidenceLabel}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-cyan-50/30"
                            >
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-cyan-100/78 transition-colors group-hover:text-cyan-50">
                              반응 보기
                              <ExternalLink
                                aria-hidden="true"
                                className="h-3 w-3"
                              />
                            </span>
                          </span>
                        </span>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[11px] font-bold leading-none ${countryToneMeta.className}`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${countryToneMeta.dotClassName}`}
                              />
                              {countryToneMeta.label}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent
                            side="top"
                            sideOffset={8}
                            hideArrow
                            className="max-w-64 border border-white/10 bg-slate-950 px-3 py-2 text-xs leading-5 text-slate-100 shadow-[0_18px_40px_rgba(2,6,23,0.45)]"
                          >
                            {countryToneMeta.description}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      {isExpanded && relatedSources.length > 0 ? (
                        <div
                          className="mt-4 border-t border-white/10 pt-4"
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => event.stopPropagation()}
                        >
                          <p className="text-xs font-bold text-cyan-50/80">
                            출처
                          </p>
                          <div className="mt-3 space-y-2">
                            {relatedSources.slice(0, 3).map((article) => (
                              <a
                                key={article.id}
                                href={article.url}
                                target="_blank"
                                rel="noreferrer"
                                className="block min-w-0 rounded-lg border border-indigo-200/12 bg-background/18 px-3 py-2.5 text-xs transition-colors hover:border-cyan-100/24 hover:bg-background/30"
                              >
                                <span className="line-clamp-2 break-words font-medium leading-5 text-foreground">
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
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
            <Button
              type="button"
              onClick={handleCountryReactionOpen}
              variant="outline"
              size="sm"
              aria-expanded={isCountryReactionListOpen}
              className={`mt-3 w-full justify-center ${actionButtonClassName}`}
            >
              <MessageCircle className="h-4 w-4" />
              각국의 반응이 궁금하신가요?
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 transition-transform ${
                  isCountryReactionListOpen ? "rotate-180" : ""
                }`}
              />
            </Button>
            {isCountryReactionListOpen ? (
              <div className="mt-3 overflow-hidden rounded-[1.1rem] border border-indigo-200/15 bg-slate-950/35 shadow-[0_18px_44px_rgba(2,6,23,0.28)]">
                <div className="border-b border-indigo-200/10 p-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={countryReactionQuery}
                      onChange={(event) =>
                        setCountryReactionQuery(event.target.value)
                      }
                      placeholder="국가명 검색"
                      className="h-10 rounded-full border-indigo-200/20 bg-background/20 pl-10 pr-4 text-sm font-semibold text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-cyan-100/30"
                    />
                  </div>
                </div>
                {perspectiveSearchCountriesStatus === "loading" &&
                countryReactionCountries.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 px-3 py-5 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    국가 목록을 불러오고 있습니다.
                  </div>
                ) : perspectiveSearchCountriesStatus === "error" &&
                  countryReactionCountries.length === 0 ? (
                  <div className="px-3 py-5 text-center">
                    <p className="text-sm font-medium text-foreground">
                      국가 목록을 불러오지 못했습니다.
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      잠시 후 다시 열어 주세요.
                    </p>
                  </div>
                ) : filteredCountryReactionCountries.length === 0 ? (
                  <div className="px-3 py-5 text-center">
                    <p className="text-sm font-medium text-foreground">
                      검색 결과가 없습니다.
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      다른 국가명으로 다시 검색해 보세요.
                    </p>
                  </div>
                ) : (
                  <div className="themed-scrollbar max-h-72 overflow-y-auto p-2">
                    {perspectiveSearchCountriesStatus === "error" ? (
                      <p className="mb-2 rounded-xl border border-amber-200/20 bg-amber-300/8 px-3 py-2 text-xs font-medium text-amber-100/85">
                        국가 목록을 새로 불러오지 못해 이전에 불러온 목록을
                        표시합니다.
                      </p>
                    ) : null}
                    <div className="grid gap-1.5">
                      {filteredCountryReactionCountries.map((country) => {
                        const dropdownFlagIconUrl = getCountryFlagIconUrl(
                          country.iso2,
                        );
                        const isSelected =
                          country.countryCode ===
                          countryReactionState.selectedCountryIso;
                        const entry =
                          countryReactionState.entries[country.countryCode];

                        return (
                          <button
                            key={`country-reaction-${country.countryCode}`}
                            type="button"
                            onClick={() => {
                              void handleCountryReactionSelect(country);
                            }}
                            className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                              isSelected
                                ? "bg-cyan-200/14 text-cyan-50"
                                : "text-foreground hover:bg-white/[0.06]"
                            }`}
                          >
                            {dropdownFlagIconUrl ? (
                              <img
                                alt=""
                                aria-hidden="true"
                                className="h-4 w-6 shrink-0 rounded-[2px] object-cover ring-1 ring-white/15"
                                draggable={false}
                                src={dropdownFlagIconUrl}
                                onError={(event) => {
                                  event.currentTarget.style.display = "none";
                                }}
                              />
                            ) : null}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">
                                {country.name}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                                {entry?.status === "ready"
                                  ? "분석 완료"
                                  : entry?.status === "loading"
                                    ? "분석 중"
                                    : "선택하기"}
                              </span>
                            </span>
                            {entry?.status === "loading" ? (
                              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-100" />
                            ) : (
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                  isSelected
                                    ? "bg-cyan-100 shadow-[0_0_14px_rgba(165,243,252,0.65)]"
                                    : "bg-slate-500/55"
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
            {selectedReactionCountry ? (
              <section
                ref={countryReactionResultRef}
                className="mt-3 min-w-0 overflow-hidden rounded-[1.1rem] border border-indigo-200/15 bg-background/18 p-4"
              >
                {selectedCountryReactionEntry?.status === "loading" ? (
                  <div className="flex min-h-28 items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {selectedReactionCountry.name} 반응을 찾고 있습니다.
                  </div>
                ) : selectedCountryReactionEntry?.status === "error" ? (
                  <div className="py-4 text-center">
                    <p className="text-sm font-medium text-foreground">
                      국가별 반응을 불러오지 못했습니다.
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {selectedCountryReactionEntry.errorMessage}
                    </p>
                  </div>
                ) : selectedCountryReactionEntry?.status === "empty" ? (
                  <div className="py-4 text-center">
                    <p className="text-sm font-medium text-foreground">
                      아직 정리된 반응이 없습니다.
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      다른 국가를 선택해 보세요.
                    </p>
                  </div>
                ) : selectedCountryReactionEntry?.status === "ready" ? (
                  <div>
                    <div className="flex items-center gap-2">
                      {getCountryFlagIconUrl(selectedReactionCountry.iso2) ? (
                        <img
                          alt=""
                          aria-hidden="true"
                          className="h-4 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-white/15"
                          draggable={false}
                          src={
                            getCountryFlagIconUrl(
                              selectedReactionCountry.iso2,
                            ) ?? undefined
                          }
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      ) : null}
                      <h5 className="text-sm font-bold text-foreground">
                        {selectedReactionCountry.name} 반응
                      </h5>
                    </div>
                    <div className="mt-4 space-y-3">
                      {selectedCountryReactionBlocks.map((block, index) => {
                        const blockTheme = getCountryReactionBlockTheme(
                          block.tone,
                        );

                        return (
                          <section
                            key={`${block.label}-${index}`}
                            className="min-w-0"
                          >
                            <p
                              className={`mb-1 flex items-center gap-2 text-[12px] font-extrabold tracking-[0.03em] ${blockTheme.labelClassName}`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 rounded-full ${blockTheme.dotClassName}`}
                              />
                              {block.label}
                            </p>
                            <p className="mb-2 text-xs leading-5 text-muted-foreground">
                              {getCountryReactionBlockDescription(block)}
                            </p>
                            <div
                              className={`rounded-xl border px-4 py-3.5 ${blockTheme.cardClassName}`}
                            >
                              <p className="whitespace-pre-line break-words text-sm font-medium leading-6 text-current">
                                {block.body}
                              </p>
                            </div>
                          </section>
                        );
                      })}
                    </div>
                    {selectedCountryReactionEntry.sources.length > 0 ? (
                      <div className="mt-4 space-y-2">
                        <p className="text-xs font-bold text-cyan-50/80">
                          출처
                        </p>
                        {selectedCountryReactionEntry.sources.map(
                          (source, index) => (
                            <a
                              key={`${source.url}:${index}`}
                              href={source.url ?? undefined}
                              target="_blank"
                              rel="noreferrer"
                              className="block min-w-0 overflow-hidden rounded-lg border border-indigo-200/15 bg-background/20 px-3 py-2.5 text-xs transition-colors hover:border-indigo-200/30 hover:bg-background/35"
                            >
                              <span className="line-clamp-2 break-words font-medium leading-5 text-foreground">
                                {source.title}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                                {source.sourceName ?? "출처 미상"}
                              </span>
                            </a>
                          ),
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="py-4 text-center">
                    <MessageCircle className="mx-auto h-5 w-5 text-cyan-100/70" />
                    <p className="mt-2 text-sm font-semibold text-foreground">
                      {selectedReactionCountry.name} 반응 보기
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      국가를 다시 선택하면 분석이 시작됩니다.
                    </p>
                  </div>
                )}
              </section>
            ) : null}
          </div>

          <div className={panelSectionClassName}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <p className={sectionLabelClassName}>맞춤 분석</p>
                {isLoggedIn ? (
                  <h3 className="flex min-w-0 justify-end text-base font-bold leading-snug text-foreground sm:text-lg">
                    <DropdownMenu
                      open={isPersonaMenuOpen}
                      onOpenChange={setIsPersonaMenuOpen}
                    >
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          disabled={personasLoading}
                          className="inline-flex max-w-full translate-y-[-1px] items-center gap-1 rounded-md border border-cyan-100/20 bg-cyan-300/8 px-1.5 py-0.5 align-baseline text-cyan-50 outline-none transition-colors hover:border-cyan-100/36 hover:bg-cyan-300/12 focus:border-cyan-100/50 disabled:cursor-wait disabled:opacity-70"
                        >
                          <span className="max-w-[13rem] truncate">
                            {getPersonaDisplayName(selectedPersona)}
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 shrink-0 text-cyan-50/75 transition-transform ${
                              isPersonaMenuOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        side="bottom"
                        sideOffset={8}
                        collisionPadding={12}
                        className="w-64 max-h-72 rounded-xl border-cyan-100/20 bg-slate-950/98 p-1.5 shadow-[0_22px_52px_rgba(2,6,23,0.45)]"
                      >
                        {personas.length === 0 ? (
                          <div className="px-3 py-2.5 text-sm font-semibold text-muted-foreground">
                            불러온 프로필이 없습니다.
                          </div>
                        ) : (
                          personas.map((persona) => {
                            const selected = persona.id === selectedPersona?.id;
                            return (
                              <DropdownMenuItem
                                key={persona.id}
                                onSelect={() =>
                                  handlePersonaSelectChange(persona.id)
                                }
                                className={`rounded-lg px-3 py-2.5 ${
                                  selected
                                    ? "bg-cyan-300/16 text-cyan-50 focus:bg-cyan-300/22 focus:text-white"
                                    : "text-slate-100 focus:bg-cyan-300/10 focus:text-white"
                                }`}
                              >
                                <span className="flex min-w-0 flex-1 items-center gap-2">
                                  {selected ? (
                                    <Check className="h-4 w-4 shrink-0 text-cyan-100" />
                                  ) : (
                                    <span className="h-4 w-4 shrink-0" />
                                  )}
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-bold">
                                      {getPersonaDisplayName(persona)}
                                    </span>
                                    <span className="mt-0.5 block text-xs font-medium text-muted-foreground">
                                      {getPersonaMetaLabel(persona)}
                                    </span>
                                  </span>
                                </span>
                              </DropdownMenuItem>
                            );
                          })
                        )}
                        <DropdownMenuSeparator className="my-1 bg-cyan-100/15" />
                        <DropdownMenuItem
                          onSelect={handleProfileManagementOpen}
                          className="rounded-lg px-3 py-2.5 text-sm font-bold text-cyan-100 focus:bg-cyan-300/12 focus:text-white"
                        >
                          프로필 관리
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </h3>
                ) : null}
              </div>
            </div>
            {personalizedSummaryState.status === "ready" &&
            displayedPersonalizedImpact ? (
              <>
                <p className="text-muted-foreground mt-4 text-sm leading-relaxed">
                  {renderHighlightedText(
                    displayedPersonalizedImpact,
                    personalizedSummaryState.highlightKeywords,
                  )}
                </p>
              </>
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
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[rgb(15_23_42/0.9)]">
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
              <div className={inlineLoadingBoxClassName}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {selectedPersonaName} 프로필 기준으로 영향을 다시 정리하고
                  있습니다.
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
