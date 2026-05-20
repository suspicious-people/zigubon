import type { IssueData } from "@/features/main/components/globe.types";
import {
  hasCurrentIssueReference,
  hasSubIssueIntent,
  parseOrdinalIndex,
} from "@/features/main/components/chatbot/intent/chatbot.reference-resolver";
import { fuzzyBestMatch } from "@/features/main/components/chatbot/intent/chatbot.fuzzy";
import { stripOrdinalText } from "@/features/main/components/chatbot/intent/chatbot.ordinal";
import type {
  CountryCatalogItem,
  DetectChatIntentOptions,
  IssueMatchResult,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  CONTEXTUAL_ISSUE_FOLLOW_UP_WORD_REGEX,
  COUNTRY_REFERENCE_REGEX,
  ISSUE_CAPABILITY_QUESTION_REGEX,
  ISSUE_CONTEXT_REFERENCE_REGEX,
  ISSUE_DATE_TEXT_REGEX,
  ISSUE_INTENT_REGEX,
  ISSUE_LIST_REGEX,
  QA_TRIGGER_REGEX,
  SUB_ISSUE_BACK_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";
import { normalizeCompact } from "@/features/main/components/chatbot/intent/chatbot.text-normalizer";

const ISSUE_TITLE_FUZZY_THRESHOLD = 0.52;
const COUNTRY_ISSUE_SUBJECT_STOPWORDS = [
  "오늘",
  "지금",
  "현재",
  "주요",
  "국가별",
  "나라별",
  "핫한",
  "top",
  "톱",
  "탑",
  "내일",
  "모레",
  "어제",
  "어저께",
  "그제",
  "그저께",
  "지난주",
  "저번주",
  "다음주",
  "지난달",
  "저번달",
  "특정",
  "날짜",
  "일자",
  "시점",
  "나라",
  "국가",
  "번",
  "번째",
  "하위",
  "서브",
  "세부",
];
const ISSUE_LIST_SCAFFOLD_WORDS = [
  "보니야",
  "하이보니",
  "하이",
  "보니",
  "좀",
  "이슈",
  "목록",
  "브리핑",
  "현황",
  "소식",
  "뉴스",
  "토픽",
  "정세",
  "정보",
  "issue",
  "issues",
  "list",
  "news",
  "topic",
  "topics",
  "보여",
  "보여줘",
  "알려",
  "알려줘",
  "열어",
  "열어줘",
  "해줘",
  "해주세요",
  "부탁",
  "줘",
];

type IssueTitleMatch = {
  issue: IssueData;
  issueNumber: number;
  matchedTitle: string;
  score: number;
  matchType: "exact" | "token";
};

function normalizeText(value: string) {
  return normalizeCompact(value);
}

function extractQuotedText(input: string) {
  const quotedMatch = input.match(/["']([^"']+)["']/);
  return quotedMatch?.[1]?.trim() || null;
}

export function getExplicitIssueReference(input: string) {
  const issueNumber = parseOrdinalIndex(input);
  if (issueNumber !== null) {
    return {
      issueNumber,
      requestedIssueName: null,
      referenceType: "number" as const,
    };
  }

  const quotedTitle = extractQuotedText(input);
  if (quotedTitle) {
    return {
      issueNumber: null,
      requestedIssueName: quotedTitle,
      referenceType: "title" as const,
    };
  }

  return {
    issueNumber: null,
    requestedIssueName: null,
    referenceType: "none" as const,
  };
}

export function isBareCountryIssueListRequest(
  input: string,
  country: CountryCatalogItem,
) {
  let remainder = normalizeText(
    stripOrdinalText(input).replace(ISSUE_DATE_TEXT_REGEX, " "),
  );

  const aliases = country.aliases
    .map((alias) => normalizeText(alias))
    .filter((alias) => alias.length >= 2)
    .sort((left, right) => right.length - left.length);

  for (const alias of aliases) {
    remainder = remainder.split(alias).join("");
  }

  for (const word of ISSUE_LIST_SCAFFOLD_WORDS) {
    const normalizedWord = normalizeText(word);
    if (normalizedWord) {
      remainder = remainder.split(normalizedWord).join("");
    }
  }

  remainder = remainder.replace(/[의은는이가을를에에서로으로와과도만]/g, "");

  return remainder.trim().length === 0;
}

export function extractIssueDateText(input: string) {
  const match = input.match(ISSUE_DATE_TEXT_REGEX);
  return match?.[0]?.replace(/\s+/g, " ").trim() ?? null;
}

export function extractUnsupportedCountryNamesFromIssueRequest(
  input: string,
  countryCatalog: CountryCatalogItem[],
  resolvedCountries: CountryCatalogItem[],
) {
  const issueKeywordMatch = input.match(ISSUE_INTENT_REGEX);
  if (!issueKeywordMatch || issueKeywordMatch.index === undefined) {
    return [];
  }

  const subject = input.slice(0, issueKeywordMatch.index).trim();
  if (!subject) {
    return [];
  }

  if (ISSUE_CONTEXT_REFERENCE_REGEX.test(subject)) {
    return [];
  }

  if (
    /^(지금|현재|방금)?\s*(보고\s*있는|보고\s*있던|보는|선택한|선택\s*중인|열어\s*둔|열려\s*있는)\s*$/.test(
      subject,
    )
  ) {
    return [];
  }

  const subjectWithoutOrdinal = stripOrdinalText(subject).trim();
  const hasKnownCountry = resolvedCountries.length > 0;
  const hasCountryPossessive = /(의|나라|국가|관련|대한|에\s*대한)\s*$/.test(
    subjectWithoutOrdinal,
  );
  const hasCountryConnector =
    /(과|랑|하고|및|,|\/|&|그리고|\band\b)/i.test(subjectWithoutOrdinal) ||
    (hasKnownCountry && /와/.test(subjectWithoutOrdinal));
  const compactSubject = subjectWithoutOrdinal.replace(/\s+/g, "");
  const isSingleBareSubject =
    !hasKnownCountry && /^[가-힣a-zA-Z]{2,12}$/.test(compactSubject);

  if (hasKnownCountry && !hasCountryConnector) {
    return [];
  }

  if (
    !hasKnownCountry &&
    !hasCountryPossessive &&
    !hasCountryConnector &&
    !isSingleBareSubject
  ) {
    return [];
  }

  let remainder = normalizeText(
    stripOrdinalText(subject).replace(ISSUE_DATE_TEXT_REGEX, " "),
  );

  for (const stopword of COUNTRY_ISSUE_SUBJECT_STOPWORDS) {
    const normalizedStopword = normalizeText(stopword);
    if (normalizedStopword) {
      remainder = remainder.split(normalizedStopword).join(" ");
    }
  }

  const aliases = countryCatalog
    .flatMap((country) => country.aliases)
    .map((alias) => normalizeText(alias))
    .filter(
      (alias) =>
        alias.length >= 2 && (alias.length >= 3 || /[가-힣]/.test(alias)),
    )
    .sort((left, right) => right.length - left.length);

  for (const alias of aliases) {
    remainder = remainder.split(alias).join(" ");
  }

  const unsupportedNames = remainder
    .split(/\s+/)
    .map((candidate) =>
      candidate
        .replace(/^(과|랑|및|그리고|하고|and)+/i, "")
        .replace(/(의|나라|국가|관련|대한|에대한)+$/g, "")
        .replace(/(과|와|랑|및|그리고|하고|and)+$/i, ""),
    )
    .filter((candidate) => candidate.length >= 2);

  return Array.from(new Set(unsupportedNames));
}

function hasIssueTitleToken(
  input: string,
  normalizedInput: string,
  token: string,
) {
  if (/^[a-z]{1,2}$/.test(token)) {
    return new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`, "i").test(input);
  }

  return normalizedInput.includes(token);
}

function getIssueTitleTokenScore(
  title: string,
  input: string,
  normalizedInput: string,
) {
  return title
    .split(/\s+/)
    .map((token) => normalizeText(token))
    .filter((token) => token.length >= 2)
    .reduce((score, token) => {
      if (hasIssueTitleToken(input, normalizedInput, token)) {
        return score + token.length;
      }
      return score;
    }, 0);
}

function findIssueTitleMatch(
  input: string,
  issues: IssueData[],
): IssueTitleMatch | null {
  const normalizedInput = normalizeText(input);
  let bestTokenMatch: IssueTitleMatch | null = null;

  for (const [index, issue] of issues.entries()) {
    const issueNumber = index + 1;
    const normalizedTitle = normalizeText(issue.title);
    if (normalizedTitle && normalizedInput.includes(normalizedTitle)) {
      return {
        issue,
        issueNumber,
        matchedTitle: issue.title,
        score: normalizedTitle.length,
        matchType: "exact",
      };
    }

    const tokenScore = getIssueTitleTokenScore(
      issue.title,
      input,
      normalizedInput,
    );
    if (!bestTokenMatch || tokenScore > bestTokenMatch.score) {
      bestTokenMatch = {
        issue,
        issueNumber,
        matchedTitle: issue.title,
        score: tokenScore,
        matchType: "token",
      };
    }
  }

  return bestTokenMatch;
}

export function resolveIssueFromInput(
  input: string,
  issues: IssueData[],
): IssueMatchResult {
  const issueNumber = parseOrdinalIndex(input);
  if (issueNumber !== null) {
    const issue = issues[issueNumber - 1] ?? null;
    return {
      issue,
      issueNumber,
      referenceType: "number",
      matchedTitle: issue?.title ?? null,
    };
  }

  const quotedTitle = extractQuotedText(input);
  if (quotedTitle) {
    const normalizedQuotedTitle = normalizeText(quotedTitle);
    const quotedIssueIndex = issues.findIndex(
      (issue) => normalizeText(issue.title) === normalizedQuotedTitle,
    );

    if (quotedIssueIndex >= 0) {
      return {
        issue: issues[quotedIssueIndex],
        issueNumber: quotedIssueIndex + 1,
        referenceType: "title",
        matchedTitle: quotedTitle,
      };
    }
  }

  const titleMatch = findIssueTitleMatch(input, issues);
  if (
    titleMatch &&
    (titleMatch.matchType === "exact" || titleMatch.score >= 2)
  ) {
    return {
      issue: titleMatch.issue,
      issueNumber: titleMatch.issueNumber,
      referenceType: "title",
      matchedTitle: titleMatch.matchedTitle,
    };
  }

  const fuzzyIssueMatch = fuzzyBestMatch(
    input,
    issues.map((issue, index) => ({
      label: issue.title,
      value: {
        issue,
        issueNumber: index + 1,
      },
    })),
    ISSUE_TITLE_FUZZY_THRESHOLD,
  );

  if (fuzzyIssueMatch) {
    return {
      issue: fuzzyIssueMatch.candidate.value.issue,
      issueNumber: fuzzyIssueMatch.candidate.value.issueNumber,
      referenceType: "title",
      matchedTitle: fuzzyIssueMatch.candidate.value.issue.title,
    };
  }

  return {
    issue: null,
    issueNumber: null,
    referenceType: "none",
    matchedTitle: null,
  };
}

export function isIssueListIntent(input: string) {
  return /(궁금|정보|이슈|목록|브리핑|현황|정세|정치|외교|안보|동향|무슨|뭐가|보여|알려)/.test(
    input,
  );
}

export function hasExplicitIssueIntent(input: string) {
  return ISSUE_INTENT_REGEX.test(input);
}

export function hasIssueContextIntent(
  input: string,
  hasResolvedCountry: boolean,
  hasContextualCountry: boolean,
) {
  return (
    hasResolvedCountry ||
    hasContextualCountry ||
    COUNTRY_REFERENCE_REGEX.test(input) ||
    ISSUE_LIST_REGEX.test(input) ||
    parseOrdinalIndex(input) !== null ||
    hasCurrentIssueReference(input)
  );
}

export function getSelectedIssueFromContext(
  options: DetectChatIntentOptions,
  country: CountryCatalogItem | null,
) {
  const selectedIssueId =
    getLastOpenedIssueIdFromContext(options, country) ??
    options.context?.selectedIssue?.issueId ??
    null;
  if (!country || !selectedIssueId) {
    return {
      issue: null,
      issueNumber: null,
    };
  }

  const issueIndex = country.issues.findIndex(
    (issue) => issue.id === selectedIssueId,
  );

  if (issueIndex < 0) {
    return {
      issue: null,
      issueNumber: null,
    };
  }

  return {
    issue: country.issues[issueIndex],
    issueNumber: issueIndex + 1,
  };
}

function getLastOpenedIssueIdFromContext(
  options: DetectChatIntentOptions,
  country: CountryCatalogItem | null,
) {
  const action = options.context?.lastExecutedAction;
  if (!action || !country) {
    return null;
  }

  if (
    action.actionId !== "OPEN_ISSUE_DETAIL" &&
    action.actionId !== "OPEN_SUB_ISSUE_LIST" &&
    action.actionId !== "OPEN_SUB_ISSUE_DETAIL"
  ) {
    return null;
  }

  const actionCountryId = action.params?.countryId;
  const actionIssueId = action.params?.issueId;
  if (
    typeof actionCountryId !== "string" ||
    actionCountryId !== country.countryId ||
    typeof actionIssueId !== "string"
  ) {
    return null;
  }

  return actionIssueId;
}

export function resolveIssueByTitleAcrossCountries(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  let bestMatch: {
    country: CountryCatalogItem;
    issue: IssueData;
    issueNumber: number;
    score: number;
  } | null = null;

  for (const country of countryCatalog) {
    const titleMatch = findIssueTitleMatch(input, country.issues);
    if (!titleMatch) {
      continue;
    }

    if (titleMatch.matchType === "exact") {
      return {
        country,
        issue: titleMatch.issue,
        issueNumber: titleMatch.issueNumber,
      };
    }

    if (!bestMatch || titleMatch.score > bestMatch.score) {
      bestMatch = {
        country,
        issue: titleMatch.issue,
        issueNumber: titleMatch.issueNumber,
        score: titleMatch.score,
      };
    }
  }

  if (!bestMatch || bestMatch.score < 3) {
    return null;
  }

  return {
    country: bestMatch.country,
    issue: bestMatch.issue,
    issueNumber: bestMatch.issueNumber,
  };
}

export function getSelectedSubIssueFromContext(
  options: DetectChatIntentOptions,
  issue: IssueData | null,
) {
  const selectedSubIssueId =
    options.context?.selectedSubIssue?.subIssueId ?? null;
  if (!issue || !selectedSubIssueId) {
    return null;
  }

  return (
    issue.subIssues.find((subIssue) => subIssue.id === selectedSubIssueId) ??
    null
  );
}

function isBareOrdinalReference(input: string) {
  if (parseOrdinalIndex(input) === null) {
    return false;
  }

  const remainingText = stripOrdinalText(input).replace(/\d{1,3}/g, " ");
  return normalizeCompact(remainingText) === "";
}

export function shouldResolveBareOrdinalAsSubIssue(
  input: string,
  options: DetectChatIntentOptions,
  issue: IssueData | null,
) {
  if (!issue || !isBareOrdinalReference(input)) {
    return false;
  }

  const actionId = options.context?.lastExecutedAction?.actionId;
  return (
    Boolean(options.context?.selectedSubIssue?.subIssueId) ||
    actionId === "OPEN_SUB_ISSUE_LIST" ||
    actionId === "OPEN_SUB_ISSUE_DETAIL"
  );
}

export function hasSubIssueNavigationContext(options: DetectChatIntentOptions) {
  const actionId = options.context?.lastExecutedAction?.actionId;
  return (
    Boolean(options.context?.selectedSubIssue?.subIssueId) ||
    actionId === "OPEN_SUB_ISSUE_LIST" ||
    actionId === "OPEN_SUB_ISSUE_DETAIL" ||
    actionId === "REJECT_OUT_OF_RANGE_SUB_ISSUE"
  );
}

export function isSubIssueBackIntent(input: string) {
  return SUB_ISSUE_BACK_REGEX.test(input.trim());
}

export function isIssueCapabilityQuestion(input: string) {
  return ISSUE_CAPABILITY_QUESTION_REGEX.test(input.replace(/\s+/g, " "));
}

function isContextualIssueFollowUpQuestion(input: string) {
  if (ISSUE_CONTEXT_REFERENCE_REGEX.test(input)) {
    return true;
  }

  const remainingText = normalizeCompact(input)
    .replace(CONTEXTUAL_ISSUE_FOLLOW_UP_WORD_REGEX, "")
    .replace(/[?!.,~]+/g, "");

  return remainingText.length === 0;
}

export function isContextualIssueIdentityQuestion(input: string) {
  return (
    ISSUE_CONTEXT_REFERENCE_REGEX.test(input) &&
    /(무슨|무엇|뭐|어떤).{0,8}(이슈|문제|항목|사안|내용)|(?:이슈|문제|항목|사안|내용).{0,8}(무슨|무엇|뭐|어떤)/.test(
      input,
    )
  );
}

export function isIssueQaQuestion(
  input: string,
  hasContextualIssue: boolean,
  hasResolvedIssue: boolean,
  _hasContextualCountry: boolean,
) {
  if (!QA_TRIGGER_REGEX.test(input)) {
    return false;
  }

  return (
    hasResolvedIssue ||
    (hasContextualIssue && isContextualIssueFollowUpQuestion(input))
  );
}

export function isSubIssueDetailReference(input: string) {
  return hasSubIssueIntent(input) && parseOrdinalIndex(input) !== null;
}
