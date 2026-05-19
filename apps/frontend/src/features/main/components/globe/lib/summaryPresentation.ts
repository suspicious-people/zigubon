import type {
  IssueSummaryFallbackTypeData,
  IssueSummaryStatusData,
} from "@/features/main/components/globe/lib/globe.types";

type SummaryReadyItem = {
  summaryStatus?: IssueSummaryStatusData | null;
};

type SummaryKeywordInput = {
  issueTitle: string;
  parentIssueTitle?: string | null;
  countryName?: string | null;
  countryCode?: string | null;
  keywords?: string[] | null;
};

export type SummaryPreview = {
  previewSentences: string[];
  hiddenSentences: string[];
  fullSentences: string[];
  hasMore: boolean;
};

const PENDING_SUMMARY_TEXT = "요약 준비 중";
const SUMMARY_STATUS_READY = "READY";
const SUMMARY_FALLBACK_TYPE_NORMAL = "NORMAL";
const SUMMARY_FALLBACK_TYPE_EXTRACTIVE = "EXTRACTIVE_FALLBACK";
const SUMMARY_FALLBACK_TYPE_EMPTY = "EMPTY_FALLBACK";
const SUMMARY_PREVIEW_SINGLE_SENTENCE_MAX_CHARS = 90;
const SUMMARY_PREVIEW_FIRST_SENTENCE_MAX_CHARS = 80;
const SUMMARY_PREVIEW_LAST_SENTENCE_MAX_CHARS = 110;
const SUMMARY_KEYWORD_MAX_COUNT = 5;
const SUMMARY_KEYWORD_PHRASE_MAX_CHARS = 24;
const SUMMARY_KEYWORD_PHRASE_MAX_TOKENS = 3;
const KEYWORD_STOP_WORDS = new Set([
  "이슈",
  "관련",
  "주요",
  "현재",
  "상황",
  "흐름",
  "기사",
  "뉴스",
  "보도",
  "전개",
  "문제",
  "분석",
  "영향",
  "중심",
  "the",
  "and",
  "for",
  "with",
  "from",
]);

function getNormalizedStatus(
  status: IssueSummaryStatusData | null | undefined,
) {
  return status?.status?.toUpperCase() ?? null;
}

function getNormalizedFallbackType(
  fallbackType: IssueSummaryFallbackTypeData | null | undefined,
) {
  return fallbackType?.toUpperCase() ?? null;
}

export function isDisplayableSummaryStatus(
  status: IssueSummaryStatusData | null | undefined,
) {
  if (getNormalizedStatus(status) !== SUMMARY_STATUS_READY) return false;

  const fallbackType =
    getNormalizedFallbackType(status?.fallbackType) ??
    SUMMARY_FALLBACK_TYPE_NORMAL;

  return (
    fallbackType === SUMMARY_FALLBACK_TYPE_NORMAL ||
    fallbackType === SUMMARY_FALLBACK_TYPE_EXTRACTIVE
  );
}

export function getSummaryDisplayPriority(
  status: IssueSummaryStatusData | null | undefined,
) {
  const normalizedStatus = getNormalizedStatus(status);
  const fallbackType = getNormalizedFallbackType(status?.fallbackType);

  if (fallbackType === SUMMARY_FALLBACK_TYPE_EMPTY) return 3;

  if (normalizedStatus === SUMMARY_STATUS_READY) {
    if (fallbackType === SUMMARY_FALLBACK_TYPE_EXTRACTIVE) return 1;
    if (!fallbackType || fallbackType === SUMMARY_FALLBACK_TYPE_NORMAL) {
      return 0;
    }
    return 3;
  }

  if (!status) return 1;

  if (normalizedStatus === "PENDING" || normalizedStatus === "PROCESSING") {
    return 2;
  }

  return 3;
}

export function sortSummaryReadyItemsForPanel<T extends SummaryReadyItem>(
  items: readonly T[],
) {
  return items
    .map((item, index) => ({
      item,
      index,
      priority: getSummaryDisplayPriority(item.summaryStatus),
    }))
    .sort(
      (left, right) =>
        left.priority - right.priority || left.index - right.index,
    )
    .map(({ item }) => item);
}

export function getSummaryTypeLabel(
  status: IssueSummaryStatusData | null | undefined,
) {
  const normalizedStatus = getNormalizedStatus(status);
  const fallbackType = getNormalizedFallbackType(status?.fallbackType);

  if (fallbackType === SUMMARY_FALLBACK_TYPE_EMPTY) return "요약 근거 부족";
  if (
    normalizedStatus === SUMMARY_STATUS_READY &&
    fallbackType === SUMMARY_FALLBACK_TYPE_EXTRACTIVE
  ) {
    return "기사 기반 간단 요약";
  }
  if (normalizedStatus === SUMMARY_STATUS_READY) return "AI 요약";
  if (normalizedStatus === "PENDING" || normalizedStatus === "PROCESSING") {
    return "요약 준비 중";
  }
  if (normalizedStatus === "FAILED") return "요약 확인 필요";
  if (normalizedStatus === "SKIPPED") return "요약 근거 부족";
  return "요약 상태 확인";
}

export function isDisplayableSummaryText(value: string | null | undefined) {
  const normalized = value?.trim() ?? "";
  return normalized !== "" && normalized !== PENDING_SUMMARY_TEXT;
}

function isStandalonePunctuationSentence(value: string) {
  return /^[\p{P}\p{S}]+$/u.test(value.replace(/\s+/g, ""));
}

function splitRawSummarySentences(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  return (normalized.match(/[^.!?。！？]+[.!?。！？]?/g) ?? [normalized])
    .map((sentence) => sentence.trim())
    .filter(
      (sentence) =>
        Boolean(sentence) && !isStandalonePunctuationSentence(sentence),
    );
}

export function splitSummarySentences(value: string, maxSentences = 3) {
  const sentences = splitRawSummarySentences(value);

  if (sentences.length <= maxSentences) return sentences;

  return [
    ...sentences.slice(0, maxSentences - 1),
    sentences.slice(maxSentences - 1).join(" "),
  ];
}

function trimPreviewSentence(value: string, maxChars: number) {
  if (value.length <= maxChars) {
    return { sentence: value, truncated: false };
  }

  const sentence = value
    .slice(0, maxChars)
    .trimEnd()
    .replace(/[\s,.;:，。！？!?]+$/u, "");

  return {
    sentence: `${sentence}...`,
    truncated: true,
  };
}

export function getSummaryPreview(value: string): SummaryPreview {
  const fullSentences = splitRawSummarySentences(value);
  if (fullSentences.length === 0) {
    return {
      previewSentences: [],
      hiddenSentences: [],
      fullSentences: [],
      hasMore: false,
    };
  }

  const previewIndexes =
    fullSentences.length <= 2 ? [0] : [0, fullSentences.length - 1];
  const previewIndexSet = new Set(previewIndexes);
  let hasTruncatedPreview = false;

  const previewSentences = previewIndexes.map((sentenceIndex) => {
    const isSingleSentence = fullSentences.length === 1;
    const maxChars = isSingleSentence
      ? SUMMARY_PREVIEW_SINGLE_SENTENCE_MAX_CHARS
      : sentenceIndex === 0
        ? SUMMARY_PREVIEW_FIRST_SENTENCE_MAX_CHARS
        : SUMMARY_PREVIEW_LAST_SENTENCE_MAX_CHARS;
    const result = trimPreviewSentence(fullSentences[sentenceIndex], maxChars);

    hasTruncatedPreview ||= result.truncated;
    return result.sentence;
  });
  const hiddenSentences = fullSentences.filter(
    (_, index) => !previewIndexSet.has(index),
  );

  return {
    previewSentences,
    hiddenSentences,
    fullSentences,
    hasMore: hiddenSentences.length > 0 || hasTruncatedPreview,
  };
}

function extractKeywordCandidates(value: string | null | undefined) {
  if (!value) return [];

  return value
    .replace(/[^\p{L}\p{N}\s/·._-]/gu, " ")
    .split(/[\s/·,.:;()[\]{}"'“”‘’|+_-]+/u)
    .map((token) => token.trim())
    .filter((token) => {
      const normalized = token.toLowerCase();
      return (
        token.length >= 2 &&
        !KEYWORD_STOP_WORDS.has(normalized) &&
        !/^\d+$/.test(token)
      );
    });
}

function containsHangul(value: string) {
  return /[\uAC00-\uD7A3]/u.test(value);
}

function containsJapaneseOrCjkScript(value: string) {
  return /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF]/u.test(value);
}

function isKoreanKeywordCandidate(value: string) {
  return containsHangul(value) && !containsJapaneseOrCjkScript(value);
}

function extractKeywordPhraseCandidates(value: string | null | undefined) {
  const tokens = extractKeywordCandidates(value);

  if (tokens.length < 2) return [];

  const maxTokenCount = Math.min(
    SUMMARY_KEYWORD_PHRASE_MAX_TOKENS,
    tokens.length,
  );
  const phrase = tokens.slice(0, maxTokenCount).join(" ");

  return phrase.length <= SUMMARY_KEYWORD_PHRASE_MAX_CHARS ? [phrase] : [];
}

export function buildSummaryKeywordBadges(input: SummaryKeywordInput) {
  const candidates = [
    ...(input.keywords ?? []),
    input.countryName,
    ...extractKeywordPhraseCandidates(input.issueTitle),
    ...extractKeywordPhraseCandidates(input.parentIssueTitle),
    ...extractKeywordCandidates(input.issueTitle),
    ...extractKeywordCandidates(input.parentIssueTitle),
  ];
  const seen = new Set<string>();

  const uniqueCandidates = candidates
    .filter((candidate): candidate is string => Boolean(candidate?.trim()))
    .filter((candidate) => {
      const normalized = candidate.toLowerCase();
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  const koreanCandidates = uniqueCandidates.filter(isKoreanKeywordCandidate);

  return (koreanCandidates.length > 0 ? koreanCandidates : uniqueCandidates).slice(
    0,
    SUMMARY_KEYWORD_MAX_COUNT,
  );
}
