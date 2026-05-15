import type {
  IssueData,
  SubIssueData,
} from "@/features/main/components/globe/lib/globe.types";

export const PENDING_SUMMARY_TEXT = "요약 정보가 아직 준비되지 않았습니다.";
export const SUMMARY_FALLBACK_TYPE_NORMAL = "NORMAL";
const SUMMARY_FALLBACK_TYPE_EMPTY = "EMPTY_FALLBACK";

type SummaryGenerationTarget = Pick<
  IssueData | SubIssueData,
  "background" | "summary" | "summaryArticles" | "summaryStatus"
>;

function normalizeStatus(value: string | null | undefined) {
  return value?.trim().toUpperCase() ?? "";
}

function normalizeFallbackType(value: string | null | undefined) {
  return value?.trim().toUpperCase() || SUMMARY_FALLBACK_TYPE_NORMAL;
}

export function hasReadyStoredSummary(
  target: SummaryGenerationTarget,
  requiresBackground: boolean,
) {
  if (target.summaryStatus) {
    const status = normalizeStatus(target.summaryStatus.status);
    const fallbackType = normalizeFallbackType(
      target.summaryStatus.fallbackType,
    );

    return (
      status === "READY" &&
      fallbackType !== SUMMARY_FALLBACK_TYPE_EMPTY &&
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

export function shouldRequestIssueSummaryGeneration(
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

  const status = normalizeStatus(summaryStatus.status);
  const fallbackType = normalizeFallbackType(summaryStatus.fallbackType);

  if (status === "UNSUPPORTED") {
    return false;
  }

  if (status === "PROCESSING" || status === "FAILED" || status === "SKIPPED") {
    return false;
  }

  if (fallbackType === SUMMARY_FALLBACK_TYPE_EMPTY) {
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

  return status === "PENDING";
}
