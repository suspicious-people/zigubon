import { fuzzyBestMatch } from "@/features/main/components/chatbot/intent/chatbot.fuzzy";
import { normalizeKoreanTypos } from "@/features/main/components/chatbot/intent/chatbot.text-normalizer";

export const KOREAN_UNIT_NUMBER_BY_TEXT = new Map<string, number>([
  ["첫", 1],
  ["일", 1],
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

export const KOREAN_TEN_NUMBER_BY_TEXT = new Map<string, number>([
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

export const KOREAN_NUMBER_TEXT_PATTERN =
  "(?:첫|한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔)(?:한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉)?";

export const ORDINAL_SUFFIX_TEXT = "(?:번\\s*째|번째|번|째)";
export const NUMERIC_RANK_SUFFIX_TEXT = "위";
export const NUMERIC_ORDINAL_REGEX = new RegExp(
  `(?:^|[^\\d])(\\d{1,3})\\s*(?:(?:${ORDINAL_SUFFIX_TEXT})|${NUMERIC_RANK_SUFFIX_TEXT})?(?=\\s*(?:이슈|하위\\s*이슈|서브\\s*이슈|세부\\s*이슈|영상|동영상|비디오|유튜브|youtube|항목|거|것|보여|열어|자세|설명|$))`,
);
export const KOREAN_ORDINAL_REGEX = new RegExp(
  `(${KOREAN_NUMBER_TEXT_PATTERN})${ORDINAL_SUFFIX_TEXT}`,
);
export const ANY_NUMERIC_ORDINAL_REGEX = new RegExp(
  `\\d{1,3}\\s*(?:${ORDINAL_SUFFIX_TEXT}|${NUMERIC_RANK_SUFFIX_TEXT})`,
  "g",
);
export const ANY_KOREAN_ORDINAL_REGEX = new RegExp(
  `(${KOREAN_NUMBER_TEXT_PATTERN})\\s*${ORDINAL_SUFFIX_TEXT}`,
  "g",
);
export const FUZZY_KOREAN_ORDINAL_LOOKAHEAD_REGEX = new RegExp(
  `(?=([가-힣]{1,4})\\s*${ORDINAL_SUFFIX_TEXT})`,
  "g",
);
export const ANY_FUZZY_KOREAN_ORDINAL_REGEX = new RegExp(
  `[가-힣]{1,4}\\s*${ORDINAL_SUFFIX_TEXT}`,
  "g",
);
export const SECOND_ISSUE_VOICE_ORDINAL_REGEX =
  /이번\s*(?=이슈|문제|항목|거|것|보여|열어|자세|설명|요약|알려)/;

const KOREAN_ORDINAL_FUZZY_CANDIDATES = Array.from(
  new Map([
    ...KOREAN_UNIT_NUMBER_BY_TEXT.entries(),
    ...KOREAN_TEN_NUMBER_BY_TEXT.entries(),
  ]),
).map(([label, value]) => ({ label, value }));

const KOREAN_ORDINAL_FUZZY_THRESHOLD = 0.5;
const ORDINAL_TYPO_REGEX = /새\s*(?=번\s*째|번째|번|째)/g;
const KOREAN_ORDINAL_DISPLAY_TEXT = new Map<number, string>([
  [1, "첫번째"],
  [2, "두번째"],
  [3, "세번째"],
  [4, "네번째"],
  [5, "다섯번째"],
  [6, "여섯번째"],
  [7, "일곱번째"],
  [8, "여덟번째"],
  [9, "아홉번째"],
  [10, "열번째"],
]);

export function formatKoreanOrdinalNumber(value: number) {
  return KOREAN_ORDINAL_DISPLAY_TEXT.get(value) ?? `${value}번째`;
}

export function normalizeOrdinalTypos(input: string) {
  return normalizeKoreanTypos(input).replace(ORDINAL_TYPO_REGEX, "세");
}

export function stripOrdinalText(input: string) {
  return normalizeOrdinalTypos(input)
    .replace(ANY_NUMERIC_ORDINAL_REGEX, " ")
    .replace(ANY_KOREAN_ORDINAL_REGEX, " ")
    .replace(ANY_FUZZY_KOREAN_ORDINAL_REGEX, " ");
}

export function parseKoreanOrdinalNumber(value: string | undefined) {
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

export function parseFuzzyKoreanOrdinalNumber(value: string | undefined) {
  const exactNumber = parseKoreanOrdinalNumber(value);
  if (exactNumber) {
    return exactNumber;
  }

  if (!value) {
    return null;
  }

  const match = fuzzyBestMatch(
    value,
    KOREAN_ORDINAL_FUZZY_CANDIDATES,
    KOREAN_ORDINAL_FUZZY_THRESHOLD,
  );

  return match?.candidate.value ?? null;
}

export function extractOrdinal(input: string) {
  const normalizedInput = normalizeOrdinalTypos(input);
  if (SECOND_ISSUE_VOICE_ORDINAL_REGEX.test(normalizedInput)) {
    return 2;
  }

  const numericMatch = normalizedInput.match(NUMERIC_ORDINAL_REGEX);
  if (numericMatch) {
    return Number(numericMatch[1]);
  }

  const ordinalMatch = normalizedInput
    .replace(/\s+/g, "")
    .match(KOREAN_ORDINAL_REGEX);
  if (ordinalMatch) {
    return parseKoreanOrdinalNumber(ordinalMatch[1]);
  }

  for (const fuzzyOrdinalMatch of normalizedInput
    .replace(/\s+/g, "")
    .matchAll(FUZZY_KOREAN_ORDINAL_LOOKAHEAD_REGEX)) {
    const ordinalNumber = parseFuzzyKoreanOrdinalNumber(fuzzyOrdinalMatch[1]);
    if (ordinalNumber) {
      return ordinalNumber;
    }
  }

  return null;
}
