import { buildCountrySelectionReply } from "@/features/main/components/chatbot/core/chatbot.logic";
import type { ChatbotReply } from "@/features/main/components/chatbot/core/chatbot.types";
import type {
  ChatIntent,
  CountryCatalogItem,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import { formatKoreanOrdinalNumber } from "@/features/main/components/chatbot/intent/chatbot.ordinal";
import { getCountryIssueFeed } from "@/features/issue/service";
import type {
  CountryIssueFeed,
  IssueFeedItem,
} from "@/features/issue/types";
import { mapCountryIssueFeedToCountryIssueData } from "@/features/main/components/globe/lib/globeVisualization.issues";
export function buildIssueCapabilityReply(
  countryCatalogById: Map<string, CountryCatalogItem>,
): ChatbotReply {
  const countryNames = Array.from(countryCatalogById.values())
    .map((country) => country.countryName)
    .join(", ");

  return {
    text: `네, 지원하는 국가라면 특정 날짜나 시간 기준 이슈를 물어볼 수 있어요.\n\n현재 이슈를 확인할 수 있는 국가는 ${countryNames}입니다.\n\n예를 들어 "2시간 전 일본 이슈 알려줘", "어제 미국 이슈 알려줘", "4월 30일 일본 주요 이슈 보여줘"처럼 시간/날짜와 나라를 함께 말해 주세요. 미래 날짜는 아직 수집 데이터가 없어서 오늘 또는 과거 날짜만 안내할 수 있어요.`,
    speechText:
      "네, 지원하는 국가라면 특정 날짜나 시간 기준 이슈를 물어볼 수 있습니다. 시간이나 날짜와 나라를 함께 말해 주세요.",
  };
}

export async function loadCurrentCountryIssueCatalog(
  country: CountryCatalogItem,
  asOf: string | null,
): Promise<CountryCatalogItem> {
  try {
    const feed = await getCountryIssueFeed(country.countryId, {
      asOf,
    });
    const countryIssueData = mapCountryIssueFeedToCountryIssueData(feed);

    return {
      ...country,
      issues: countryIssueData.issues,
    };
  } catch {
    return country;
  }
}

export async function resolveIssueQaIntentTarget(
  intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
  asOf: string | null,
): Promise<Extract<ChatIntent, { type: "ISSUE_QA" }>> {
  if (!intent.country || intent.issue) {
    return intent;
  }

  if (intent.issueNumber === null && !intent.requestedIssueName) {
    return intent;
  }

  const currentCountry = await loadCurrentCountryIssueCatalog(
    intent.country,
    asOf,
  );
  const currentIssue = resolveCurrentIssueQaReference(intent, currentCountry);

  if (!currentIssue) {
    return {
      ...intent,
      country: currentCountry,
    };
  }

  return {
    ...intent,
    country: currentCountry,
    issue: currentIssue,
    issueNumber:
      currentCountry.issues.findIndex((issue) => issue.id === currentIssue.id) +
      1,
    referenceType: intent.referenceType === "none" ? "number" : intent.referenceType,
  };
}

export function resolveCurrentIssueQaReference(
  intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
  country: CountryCatalogItem,
) {
  if (intent.issueNumber !== null) {
    return country.issues[intent.issueNumber - 1] ?? null;
  }

  const requestedTitle = intent.requestedIssueName ?? null;
  if (!requestedTitle) {
    return null;
  }

  const normalizedTitle = normalizeIssueLookupText(requestedTitle);
  return (
    country.issues.find(
      (issue) => normalizeIssueLookupText(issue.title) === normalizedTitle,
    ) ??
    country.issues.find((issue) =>
      normalizeIssueLookupText(issue.title).includes(normalizedTitle),
    ) ??
    null
  );
}

export function resolveCurrentCountryIssue(
  intent: Extract<ChatIntent, { type: "COUNTRY_ISSUE_DETAIL" }>,
  country: CountryCatalogItem,
) {
  if (intent.issueNumber !== null) {
    return country.issues[intent.issueNumber - 1] ?? null;
  }

  const requestedTitle =
    intent.requestedIssueName ?? intent.issue?.title ?? null;
  if (!requestedTitle) {
    return intent.issue
      ? (country.issues.find((issue) => issue.id === intent.issue?.id) ?? null)
      : null;
  }

  const normalizedTitle = normalizeIssueLookupText(requestedTitle);
  return (
    country.issues.find(
      (issue) => normalizeIssueLookupText(issue.title) === normalizedTitle,
    ) ??
    country.issues.find((issue) =>
      normalizeIssueLookupText(issue.title).includes(normalizedTitle),
    ) ??
    null
  );
}

export type CountryIssueDateRequest =
  | HistoricalIssueDateRequest
  | FutureIssueDateRequest;

export type FutureIssueDateRequest = {
  isoDate: string;
  kind: "future";
  label: string;
};

export type HistoricalIssueDateRequest = {
  asOf: string;
  kind: "past";
  isoDate: string;
  label: string;
  note?: string;
};

const SEOUL_OFFSET_HOURS = 9;
const SEOUL_OFFSET_MS = SEOUL_OFFSET_HOURS * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function resolveCountryIssueDateRequest(
  input: string,
  dateText?: string | null,
): CountryIssueDateRequest | null {
  const trimmedInput = [input, dateText]
    .filter((value): value is string => Boolean(value?.trim()))
    .join(" ")
    .trim();

  if (/(다음\s*주|내주)/.test(trimmedInput)) {
    return buildRelativeFutureIssueDateRequest(7, "다음주");
  }

  if (/모레/.test(trimmedInput)) {
    return buildRelativeFutureIssueDateRequest(2, "모레");
  }

  if (/내일/.test(trimmedInput)) {
    return buildRelativeFutureIssueDateRequest(1, "내일");
  }

  if (/(어제|어저께)/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateRequest(-1, "어제");
  }

  if (/(그제|그저께)/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateRequest(-2, "그제");
  }

  if (/방금|아까/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateTimeRequest(30, "minute", "30분 전");
  }

  const relativeAgoMatch = trimmedInput.match(
    /(\d{1,3})\s*(분|시간|일|주|개월|달)\s*전/,
  );
  if (relativeAgoMatch) {
    const amount = Number(relativeAgoMatch[1]);
    const unitText = relativeAgoMatch[2];
    const unit =
      unitText === "분"
        ? "minute"
        : unitText === "시간"
          ? "hour"
          : unitText === "일"
            ? "day"
            : unitText === "주"
              ? "week"
              : "month";

    return buildRelativeSeoulIssueDateTimeRequest(
      amount,
      unit,
      `${amount}${unitText} 전`,
    );
  }

  if (/(지난|저번)\s*주/.test(trimmedInput)) {
    return buildPreviousWeekIssueDateRequest();
  }

  if (/(일주일|1\s*주)\s*전/.test(trimmedInput)) {
    return buildRelativeSeoulIssueDateRequest(-7, "일주일 전");
  }

  if (/(지난|저번)\s*달/.test(trimmedInput)) {
    return buildPreviousMonthIssueDateRequest();
  }

  const isoDateMatch = trimmedInput.match(
    /(20\d{2})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})일?/,
  );
  if (isoDateMatch) {
    return buildExplicitSeoulIssueDateRequest(
      Number(isoDateMatch[1]),
      Number(isoDateMatch[2]),
      Number(isoDateMatch[3]),
    );
  }

  const monthDayMatch = trimmedInput.match(/(\d{1,2})월\s*(\d{1,2})일/);
  if (monthDayMatch) {
    const today = getSeoulDateParts(0);
    return buildExplicitSeoulIssueDateRequest(
      today.year,
      Number(monthDayMatch[1]),
      Number(monthDayMatch[2]),
    );
  }

  return null;
}

export function buildRelativeSeoulIssueDateRequest(
  dayOffset: number,
  label: string,
): HistoricalIssueDateRequest {
  const dateParts = getSeoulDateParts(dayOffset);
  return {
    kind: "past",
    label,
    isoDate: formatDateParts(dateParts),
    asOf: formatSeoulEndOfDayAsOf(dateParts),
  };
}

export function buildRelativeSeoulIssueDateTimeRequest(
  amount: number,
  unit: "minute" | "hour" | "day" | "week" | "month",
  label: string,
): HistoricalIssueDateRequest | null {
  if (!Number.isFinite(amount) || amount < 1) {
    return null;
  }

  const multiplier =
    unit === "minute"
      ? MINUTE_MS
      : unit === "hour"
        ? HOUR_MS
        : unit === "day"
          ? DAY_MS
          : unit === "week"
            ? 7 * DAY_MS
            : 30 * DAY_MS;
  const target = new Date(Date.now() - amount * multiplier);
  const dateParts = getSeoulDatePartsFromDate(target);

  return {
    kind: "past",
    label,
    isoDate: formatDateParts(dateParts),
    asOf: formatDateAsSeoulIso(target),
  };
}

export function buildRelativeFutureIssueDateRequest(
  dayOffset: number,
  label: string,
): FutureIssueDateRequest {
  const dateParts = getSeoulDateParts(dayOffset);
  return {
    kind: "future",
    label,
    isoDate: formatDateParts(dateParts),
  };
}

export function buildPreviousWeekIssueDateRequest(): HistoricalIssueDateRequest {
  const today = getSeoulDateParts(0);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  const dayOfWeek = new Date(todayUtc).getUTCDay();
  const daysSincePreviousSunday = dayOfWeek === 0 ? 7 : dayOfWeek;
  const target = new Date(
    todayUtc - daysSincePreviousSunday * 24 * 60 * 60 * 1000,
  );
  const dateParts = {
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    day: target.getUTCDate(),
  };
  const isoDate = formatDateParts(dateParts);

  return {
    kind: "past",
    label: `지난주 말(${isoDate})`,
    isoDate,
    asOf: formatSeoulEndOfDayAsOf(dateParts),
    note: "주간 집계가 아니라 지난주 말 기준 최신 수집 이슈입니다.",
  };
}

export function buildPreviousMonthIssueDateRequest(): HistoricalIssueDateRequest {
  const today = getSeoulDateParts(0);
  const lastDayOfPreviousMonth = new Date(
    Date.UTC(today.year, today.month - 1, 0),
  );
  const dateParts = {
    year: lastDayOfPreviousMonth.getUTCFullYear(),
    month: lastDayOfPreviousMonth.getUTCMonth() + 1,
    day: lastDayOfPreviousMonth.getUTCDate(),
  };
  const isoDate = formatDateParts(dateParts);

  return {
    kind: "past",
    label: `지난달 말(${isoDate})`,
    isoDate,
    asOf: formatSeoulEndOfDayAsOf(dateParts),
    note: "월간 집계가 아니라 지난달 말 기준 최신 수집 이슈입니다.",
  };
}

export function buildExplicitSeoulIssueDateRequest(
  year: number,
  month: number,
  day: number,
): CountryIssueDateRequest | null {
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const dateParts = { year, month, day };
  const isoDate = formatDateParts(dateParts);
  const today = getSeoulDateParts(0);
  if (compareDateParts(dateParts, today) > 0) {
    return {
      kind: "future",
      label: `${month}월 ${day}일`,
      isoDate,
    };
  }

  return {
    kind: "past",
    label: `${month}월 ${day}일`,
    isoDate,
    asOf: formatSeoulEndOfDayAsOf(dateParts),
  };
}

export function getSeoulDateParts(dayOffset: number) {
  const shiftedNow = new Date(Date.now() + SEOUL_OFFSET_MS);
  const targetUtcTime = Date.UTC(
    shiftedNow.getUTCFullYear(),
    shiftedNow.getUTCMonth(),
    shiftedNow.getUTCDate() + dayOffset,
  );
  const target = new Date(targetUtcTime);

  return {
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    day: target.getUTCDate(),
  };
}

export function getSeoulDatePartsFromDate(date: Date) {
  const shiftedDate = new Date(date.getTime() + SEOUL_OFFSET_MS);

  return {
    year: shiftedDate.getUTCFullYear(),
    month: shiftedDate.getUTCMonth() + 1,
    day: shiftedDate.getUTCDate(),
  };
}

export function formatDateParts(dateParts: {
  year: number;
  month: number;
  day: number;
}) {
  return [
    dateParts.year,
    String(dateParts.month).padStart(2, "0"),
    String(dateParts.day).padStart(2, "0"),
  ].join("-");
}

export function formatSeoulEndOfDayAsOf(dateParts: {
  year: number;
  month: number;
  day: number;
}) {
  return `${formatDateParts(dateParts)}T23:59:59+09:00`;
}

export function formatDateAsSeoulIso(date: Date) {
  const shiftedDate = new Date(date.getTime() + SEOUL_OFFSET_MS);
  return `${formatDateParts({
    year: shiftedDate.getUTCFullYear(),
    month: shiftedDate.getUTCMonth() + 1,
    day: shiftedDate.getUTCDate(),
  })}T${String(shiftedDate.getUTCHours()).padStart(2, "0")}:${String(
    shiftedDate.getUTCMinutes(),
  ).padStart(2, "0")}:${String(shiftedDate.getUTCSeconds()).padStart(
    2,
    "0",
  )}+09:00`;
}

export function compareDateParts(
  left: {
    year: number;
    month: number;
    day: number;
  },
  right: {
    year: number;
    month: number;
    day: number;
  },
) {
  const leftTime = Date.UTC(left.year, left.month - 1, left.day);
  const rightTime = Date.UTC(right.year, right.month - 1, right.day);
  return leftTime - rightTime;
}

export async function buildDatedCountryIssueListReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
): Promise<ChatbotReply> {
  try {
    const feed = await getCountryIssueFeed(country.countryId, {
      asOf: dateRequest.asOf,
    });

    return formatDatedCountryIssueListReply(
      country,
      dateRequest,
      feed,
    );
  } catch {
    return buildDatedIssueFeedUnavailableReply(country, dateRequest);
  }
}

export async function buildDatedCountryIssueDetailReply(
  intent: Extract<ChatIntent, { type: "COUNTRY_ISSUE_DETAIL" }>,
  dateRequest: HistoricalIssueDateRequest,
): Promise<ChatbotReply> {
  if (!intent.country) {
    return buildCountrySelectionReply();
  }

  try {
    const feed = await getCountryIssueFeed(
      intent.country.countryId,
      {
        asOf: dateRequest.asOf,
      },
    );

    const matchedIssue = resolveDatedIssueFeedItem(
      intent,
      feed.issues,
    );
    if (!matchedIssue) {
      return {
        text: `${dateRequest.label} 기준 ${intent.country.countryName} 이슈 목록에서 요청한 항목을 찾지 못했어요.\n\n확인 가능한 항목은 아래와 같습니다.\n\n${formatDatedIssueTitles(feed.issues)}`,
        speechText: `${dateRequest.label} 기준 ${intent.country.countryName} 이슈 목록에서 요청한 항목을 찾지 못했어요.`,
      };
    }

    return formatDatedCountryIssueDetailReply(
      intent.country,
      dateRequest,
      feed,
      matchedIssue,
    );
  } catch {
    return buildDatedIssueFeedUnavailableReply(intent.country, dateRequest);
  }
}

export function formatDatedCountryIssueListReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
  feed: CountryIssueFeed,
): ChatbotReply {
  if (feed.issues.length === 0) {
    return {
      text: `${dateRequest.label} 기준으로는 ${country.countryName} 이슈 목록이 아직 없어요.\n\n그 날짜에 저장된 이슈가 없거나, ${country.countryName}에 연결된 이슈가 아직 등록되지 않은 상태입니다. 다른 날짜나 다른 나라로 다시 물어봐 주세요.`,
      speechText: `${dateRequest.label} 기준 ${country.countryName} 이슈 목록이 아직 없어요.`,
    };
  }

  const runAtText = formatPipelineRunAt(feed.pipelineRun?.runAt ?? null);
  const issueListText = formatDatedIssueTitles(feed.issues);
  const noteText = dateRequest.note ? `\n\n참고: ${dateRequest.note}` : "";

  return {
    text: `${dateRequest.label} 기준 ${country.countryName}의 주요 이슈 ${feed.issues.length}개입니다.${runAtText ? `\n\n확인 기준 시각: ${runAtText}` : ""}${noteText}\n\n${issueListText}\n\n현재 화면은 오늘 기준 목록이라 자동으로 바꾸지 않았어요. 자세히 보려면 "${dateRequest.label} ${country.countryName} 첫번째 이슈 설명해줘"처럼 물어봐 주세요.`,
    speechText: `${dateRequest.label} 기준 ${country.countryName}의 주요 이슈 ${feed.issues.length}개를 찾았습니다.`,
  };
}

export function formatDatedCountryIssueDetailReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
  feed: CountryIssueFeed,
  issue: IssueFeedItem,
): ChatbotReply {
  const issueIndex = feed.issues.findIndex(
    (candidate) => candidate.id === issue.id,
  );
  const issueNumberText =
    issueIndex >= 0 ? `${formatKoreanOrdinalNumber(issueIndex + 1)} ` : "";
  const runAtText = formatPipelineRunAt(feed.pipelineRun?.runAt ?? null);
  const sourcesText = formatArticleSources(issue.summaryArticles);
  const noteText = dateRequest.note ? `\n\n참고: ${dateRequest.note}` : "";

  return {
    text: `${dateRequest.label} 기준 ${country.countryName}의 ${issueNumberText}이슈는 "${issue.title}"입니다.${runAtText ? `\n\n확인 기준 시각: ${runAtText}` : ""}${noteText}\n\n${issue.summary}${sourcesText ? `\n\n근거/출처:\n${sourcesText}` : ""}`,
    speechText: `${dateRequest.label} 기준 ${country.countryName}의 ${issueNumberText}이슈는 ${issue.title}입니다.`,
  };
}

export function buildFutureCountryIssueReply(
  country: CountryCatalogItem,
  dateRequest: FutureIssueDateRequest,
): ChatbotReply {
  return {
    text: `${dateRequest.label}(${dateRequest.isoDate})의 ${country.countryName} 이슈는 아직 알 수 없어요.\n\n아직 오지 않은 날짜라 오늘 목록으로 대신 보여드리면 헷갈릴 수 있어 화면은 그대로 두었습니다. 오늘이나 지난 날짜로 다시 물어봐 주세요.`,
    speechText: `${dateRequest.label}의 ${country.countryName} 이슈는 아직 알 수 없어요.`,
  };
}

export function buildDatedIssueFeedUnavailableReply(
  country: CountryCatalogItem,
  dateRequest: HistoricalIssueDateRequest,
): ChatbotReply {
  return {
    text: `${dateRequest.label} 기준 ${country.countryName} 이슈를 확인하지 못했어요.\n\n해당 날짜의 목록을 찾을 수 없어서 오늘 화면으로 대신 바꾸지는 않았습니다. 잠시 후 다시 시도하거나 다른 날짜로 물어봐 주세요.`,
    speechText: `${dateRequest.label} 기준 ${country.countryName} 이슈를 확인하지 못했어요.`,
  };
}

export function resolveDatedIssueFeedItem(
  intent: Extract<ChatIntent, { type: "COUNTRY_ISSUE_DETAIL" }>,
  issues: IssueFeedItem[],
) {
  if (intent.issueNumber !== null) {
    return issues[intent.issueNumber - 1] ?? null;
  }

  const requestedTitle =
    intent.requestedIssueName ?? intent.issue?.title ?? null;
  if (!requestedTitle) {
    return null;
  }

  const normalizedTitle = normalizeIssueLookupText(requestedTitle);
  return (
    issues.find(
      (issue) => normalizeIssueLookupText(issue.title) === normalizedTitle,
    ) ??
    issues.find((issue) =>
      normalizeIssueLookupText(issue.title).includes(normalizedTitle),
    ) ??
    null
  );
}

export function normalizeIssueLookupText(value: string) {
  return value.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
}

export function formatDatedIssueTitles(issues: IssueFeedItem[]) {
  if (issues.length === 0) {
    return "표시할 이슈가 없습니다.";
  }

  return issues
    .map((issue, index) => {
      const summary = issue.summary?.trim();
      return `${index + 1}. ${issue.title}${summary ? `\n   ${summary}` : ""}`;
    })
    .join("\n");
}

export function formatPipelineRunAt(runAt: string | null) {
  if (!runAt) {
    return null;
  }

  const parsed = new Date(runAt);
  if (Number.isNaN(parsed.getTime())) {
    return runAt;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(parsed);
}

export function formatArticleSources(
  sources: IssueFeedItem["summaryArticles"],
) {
  return sources
    .slice(0, 3)
    .map((source, index) => {
      const sourceName = source.sourceName ? ` (${source.sourceName})` : "";
      return `${index + 1}. ${source.title}${sourceName}${source.url ? `\n   ${source.url}` : ""}`;
    })
    .join("\n");
}

export function buildIssueQaFallbackReply(
  intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
): ChatbotReply {
  if (!intent.issue) {
    return {
      text: "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택해 주세요.",
      speechText: "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택해 주세요.",
    };
  }

  const targetTitle = intent.subIssue?.title ?? intent.issue.title;
  const summary = intent.subIssue?.detail ?? intent.issue.summary;

  return {
    text: `"${targetTitle}"에 대해 현재 화면에 있는 요약 기준으로 답변드릴게요.\n\n${summary}\n\n관련 기사 기반의 추가 근거는 아직 불러오지 못했습니다.`,
    speechText: `${targetTitle}에 대해 현재 화면에 있는 요약 기준으로 답변드릴게요.`,
  };
}

export function buildIssueQaSpeechText(answer: string) {
  const [firstParagraph] = answer.split(/\n\s*\n/);
  return firstParagraph?.trim() || "이슈에 대한 답변을 준비했습니다.";
}
