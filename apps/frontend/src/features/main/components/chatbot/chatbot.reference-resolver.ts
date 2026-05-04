import type { ChatbotContext } from "@/features/main/components/chatbot/chatbot.context";

const KOREAN_UNIT_NUMBER_BY_TEXT = new Map<string, number>([
  ["첫", 1],
  ["한", 1],
  ["하나", 1],
  ["두", 2],
  ["둘", 2],
  ["세", 3],
  ["셋", 3],
  ["네", 4],
  ["넷", 4],
  ["다섯", 5],
  ["여섯", 6],
  ["일곱", 7],
  ["여덟", 8],
  ["아홉", 9],
]);

const KOREAN_TEN_NUMBER_BY_TEXT = new Map<string, number>([
  ["열", 10],
  ["스무", 20],
  ["스물", 20],
  ["서른", 30],
  ["마흔", 40],
  ["쉰", 50],
  ["예순", 60],
  ["일흔", 70],
  ["여든", 80],
  ["아흔", 90],
]);

const KOREAN_NUMBER_TEXT_PATTERN =
  "(?:첫|한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔)(?:한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉)?";

const NUMERIC_REFERENCE_REGEX =
  /(?:^|[^\d])(\d{1,3})\s*(?:번\s*째|번째|번|째)?(?=\s*(?:이슈|하위\s*이슈|서브\s*이슈|세부\s*이슈|항목|거|것|보여|열어|자세|설명|$))/;
const KOREAN_ORDINAL_REFERENCE_REGEX = new RegExp(
  `(${KOREAN_NUMBER_TEXT_PATTERN})(?:번째|번|째)`,
);
const CURRENT_COUNTRY_REGEX = /(이|그|해당|현재)\s*(나라|국가)/;
const CURRENT_ISSUE_REGEX = /(이|그|해당|현재)\s*(이슈|문제|항목)/;
const CURRENT_SUB_ISSUE_REGEX =
  /(이|그|해당|현재)\s*(하위\s*이슈|서브\s*이슈|세부\s*이슈)/;
const RECENT_REFERENCE_REGEX =
  /(방금|아까|직전|마지막).*(본|열었던|봤던|확인한|연)/;
const SUB_ISSUE_WORD_REGEX = /(하위\s*이슈|서브\s*이슈|세부\s*이슈)/;

export type NumberReferenceResult =
  | {
      ok: true;
      index: number;
    }
  | {
      ok: false;
      reason: "missing" | "out_of_range";
      index?: number;
    };

export function parseOrdinalIndex(input: string) {
  const numericMatch = input.match(NUMERIC_REFERENCE_REGEX);
  if (numericMatch) {
    return Number(numericMatch[1]);
  }

  const ordinalMatch = input
    .replace(/\s+/g, "")
    .match(KOREAN_ORDINAL_REFERENCE_REGEX);
  if (!ordinalMatch) {
    return null;
  }

  return parseKoreanOrdinalNumber(ordinalMatch[1]);
}

function parseKoreanOrdinalNumber(value: string | undefined) {
  if (!value) {
    return null;
  }

  const unitNumber = KOREAN_UNIT_NUMBER_BY_TEXT.get(value);
  if (unitNumber) {
    return unitNumber;
  }

  const tenNumber = KOREAN_TEN_NUMBER_BY_TEXT.get(value);
  if (tenNumber) {
    return tenNumber;
  }

  for (const [tenText, tenValue] of Array.from(
    KOREAN_TEN_NUMBER_BY_TEXT.entries(),
  ).sort((left, right) => right[0].length - left[0].length)) {
    if (!value.startsWith(tenText)) {
      continue;
    }

    const unitText = value.slice(tenText.length);
    const trailingUnitNumber = KOREAN_UNIT_NUMBER_BY_TEXT.get(unitText);
    if (trailingUnitNumber) {
      return tenValue + trailingUnitNumber;
    }
  }

  return null;
}

export function resolveIssueNumberReference(
  input: string,
  context?: ChatbotContext,
): NumberReferenceResult {
  const index = parseOrdinalIndex(input);
  if (index === null) {
    return {
      ok: false,
      reason: "missing",
    };
  }

  const issue = context?.visibleIssueList?.find(
    (candidate) => candidate.index === index,
  );
  if (!issue) {
    return {
      ok: false,
      reason: "out_of_range",
      index,
    };
  }

  return {
    ok: true,
    index,
  };
}

export function resolveSubIssueNumberReference(
  input: string,
  context?: ChatbotContext,
): NumberReferenceResult {
  const index = parseOrdinalIndex(input);
  if (index === null) {
    return {
      ok: false,
      reason: "missing",
    };
  }

  const subIssue = context?.visibleSubIssueList?.find(
    (candidate) => candidate.index === index,
  );
  if (!subIssue) {
    return {
      ok: false,
      reason: "out_of_range",
      index,
    };
  }

  return {
    ok: true,
    index,
  };
}

export function hasCurrentCountryReference(input: string) {
  return CURRENT_COUNTRY_REGEX.test(input);
}

export function hasCurrentIssueReference(input: string) {
  return CURRENT_ISSUE_REGEX.test(input) || RECENT_REFERENCE_REGEX.test(input);
}

export function hasCurrentSubIssueReference(input: string) {
  return CURRENT_SUB_ISSUE_REGEX.test(input);
}

export function hasSubIssueIntent(input: string) {
  return SUB_ISSUE_WORD_REGEX.test(input);
}
