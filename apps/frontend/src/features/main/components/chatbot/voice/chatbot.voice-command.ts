const VOICE_WAKE_PHRASES = [
  "하이보니",
  "하이본이",
  "하이보니야",
  "하이버니",
  "하이번이",
  "아이보니",
  "아이본이",
  "아이버니",
  "헬로우보니",
  "헬로보니",
  "헬로우버니",
  "헬로버니",
  "헤이보니",
  "헤이버니",
  "해이보니",
  "해이버니",
  "하이보닝",
  "아이보닝",
  "보니야",
  "언니야",
];

const VOICE_WAKE_EXACT_PHRASES = ["하이빅스비", "하이빅스비야"];

const VOICE_CLOSE_PHRASES = [
  "굿바이보니",
  "굿바이본이",
  "굿바이버니",
  "바이보니",
  "바이본이",
  "바이보닝",
  "바이오니아",
  "바이버니",
  "바이번이",
  "빠이보니",
  "빠이본이",
  "빠이버니",
  "잘가보니",
  "잘가버니",
  "아이보리",
];

const VOICE_CONTEXTUAL_COMMAND_ALIASES = ["아이보리"];
const VOICE_BONI_NAME_TYPO_REGEX =
  /^(\s*)(언니\s*야|보니\s*와|아로니아|폰이\s*야?|전이\s*야?|소니\s*야?|보디아)(?=\s|$|[?!.,~])/;
const VOICE_KOREA_NAME_TYPO_REGEX =
  /(^|[^가-힣])한\s*곡(?=\s*(?:보여|보고|이슈|뉴스|목록|브리핑|현황|소식|알려|열어|가자|가\s*보자|보고\s*싶어|$|[?!.,~]))/g;
const VOICE_ISSUE_TYPO_REGEX =
  /(^|[^가-힣])이\s*수(?=\s*(?:좀\s*)?(?:알려|보여|열어|목록|브리핑|현황|소식|뉴스|요약|배경|관련|설명|\d+\s*번|[일이삼사오육칠팔구십한두세네넷다섯여섯일곱여덟아홉열]\s*번|$|[?!.,~]))/g;
const VOICE_ISSUE_SUMMARY_TYPO_REGEX = /((?:이슈|문제|항목).{0,14})연락\s*해/g;
const VOICE_PERSONALIZED_MORNING_TYPO_REGEX = /내일\s*아침\s*(예약|요약)?/g;
const VOICE_JAPAN_MINUTE_TYPO_REGEX =
  /(^|[^가-힣0-9])(?:1\s*분|일\s*분)(?=\s*(?:이슈|뉴스|목록|브리핑|현황|소식|정세|정치|외교|안보|동향|반응|관점|시각|입장|대응|보여|알려|열어|가자|가\s*보자|보고\s*싶어|로|으로|에서|에서는|은|는|$|[?!.,~]))/g;
const KOREAN_ORDINAL_PATTERN =
  "[일이삼사오육칠팔구십한두세네넷다섯여섯일곱여덟아홉열]+";

export function normalizeVoiceCommand(input: string) {
  return input
    .replace(/\s+/g, "")
    .replace(/[?!.,~"'“”‘’]/g, "")
    .trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toFlexiblePhrasePattern(value: string) {
  return value
    .trim()
    .split("")
    .map((character) => `${escapeRegExp(character)}\\s*`)
    .join("");
}

function buildCountryIssueSummaryTypoRegex(countryAliases: string[]) {
  const aliasPattern = Array.from(
    new Set(
      countryAliases
        .map((alias) => alias.trim())
        .filter((alias) => alias.length >= 2),
    ),
  )
    .sort((left, right) => right.length - left.length)
    .map(toFlexiblePhrasePattern)
    .join("|");

  if (!aliasPattern) {
    return null;
  }

  return new RegExp(
    `((?:${aliasPattern})(?:의\\s*)?(?:\\d{1,3}|${KOREAN_ORDINAL_PATTERN})\\s*(?:번|번째)\\s*)이\\s*수\\s*역(?=\\s*(?:해|해줘|해\\s*줘|줘|요약|알려|설명|$|[?!.,~]))`,
    "gi",
  );
}

function buildCountryIssueTypoRegex(countryAliases: string[]) {
  const aliasPattern = Array.from(
    new Set(
      countryAliases
        .map((alias) => alias.trim())
        .filter((alias) => alias.length >= 2),
    ),
  )
    .sort((left, right) => right.length - left.length)
    .map(toFlexiblePhrasePattern)
    .join("|");

  if (!aliasPattern) {
    return null;
  }

  return new RegExp(
    `((?:${aliasPattern})(?:의\\s*)?\\s*)인\\s*수(?=\\s*(?:좀\\s*)?(?:알려|보여|열어|목록|브리핑|현황|소식|뉴스|요약|배경|관련|설명|\\d+\\s*번|${KOREAN_ORDINAL_PATTERN}\\s*번|$|[?!.,~]))`,
    "g",
  );
}

export function normalizeVoiceChatTranscript(
  input: string,
  options?: {
    countryAliases?: string[];
    hasCountryContext?: boolean;
  },
) {
  const countryIssueTypoRegex = buildCountryIssueTypoRegex(
    options?.countryAliases ?? [],
  );
  const issueSummaryTypoRegex = buildCountryIssueSummaryTypoRegex(
    options?.countryAliases ?? [],
  );
  const countryIssueNormalized = countryIssueTypoRegex
    ? input.replace(countryIssueTypoRegex, "$1이슈")
    : input;
  const issueSummaryNormalized = issueSummaryTypoRegex
    ? countryIssueNormalized.replace(issueSummaryTypoRegex, "$1이슈 요약")
    : countryIssueNormalized;
  const boniNameNormalized = issueSummaryNormalized.replace(
    VOICE_BONI_NAME_TYPO_REGEX,
    "$1보니야",
  );
  const koreaNameNormalized = boniNameNormalized.replace(
    VOICE_KOREA_NAME_TYPO_REGEX,
    "$1한국",
  );
  const personalizedMorningNormalized = koreaNameNormalized.replace(
    VOICE_PERSONALIZED_MORNING_TYPO_REGEX,
    "내 맞춤 요약",
  );
  const japanMinuteNormalized = personalizedMorningNormalized.replace(
    VOICE_JAPAN_MINUTE_TYPO_REGEX,
    `$1${options?.hasCountryContext ? "일번" : "일본"}`,
  );

  return japanMinuteNormalized
    .replace(VOICE_ISSUE_SUMMARY_TYPO_REGEX, "$1요약해")
    .replace(VOICE_ISSUE_TYPO_REGEX, "$1이슈");
}

function getEditDistance(left: string, right: string) {
  const rowCount = left.length + 1;
  const columnCount = right.length + 1;
  const matrix = Array.from({ length: rowCount }, () =>
    Array<number>(columnCount).fill(0),
  );

  for (let row = 0; row < rowCount; row += 1) {
    matrix[row][0] = row;
  }

  for (let column = 0; column < columnCount; column += 1) {
    matrix[0][column] = column;
  }

  for (let row = 1; row < rowCount; row += 1) {
    for (let column = 1; column < columnCount; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost,
      );
    }
  }

  return matrix[left.length][right.length];
}

function matchesVoicePhrase(
  normalizedInput: string,
  phrases: string[],
  maxDistance: number,
) {
  if (!normalizedInput) {
    return false;
  }

  if (phrases.some((phrase) => normalizedInput === phrase)) {
    return true;
  }

  return phrases.some((phrase) => {
    if (Math.abs(normalizedInput.length - phrase.length) > maxDistance) {
      return false;
    }

    return getEditDistance(normalizedInput, phrase) <= maxDistance;
  });
}

function matchesExactVoicePhrase(normalizedInput: string, phrases: string[]) {
  if (!normalizedInput) {
    return false;
  }

  return phrases.some((phrase) => normalizedInput === phrase);
}

export function isContextualVoiceCommandAlias(normalizedInput: string) {
  return matchesExactVoicePhrase(
    normalizedInput,
    VOICE_CONTEXTUAL_COMMAND_ALIASES,
  );
}

export function isVoiceWakeCommand(normalizedInput: string) {
  if (matchesExactVoicePhrase(normalizedInput, VOICE_CLOSE_PHRASES)) {
    return false;
  }

  if (matchesExactVoicePhrase(normalizedInput, VOICE_WAKE_EXACT_PHRASES)) {
    return true;
  }

  return matchesVoicePhrase(normalizedInput, VOICE_WAKE_PHRASES, 2);
}

export function isVoiceCloseCommand(normalizedInput: string) {
  if (
    matchesExactVoicePhrase(normalizedInput, VOICE_WAKE_PHRASES) ||
    matchesExactVoicePhrase(normalizedInput, VOICE_WAKE_EXACT_PHRASES)
  ) {
    return false;
  }

  return (
    matchesExactVoicePhrase(normalizedInput, VOICE_CLOSE_PHRASES) ||
    matchesVoicePhrase(normalizedInput, VOICE_CLOSE_PHRASES, 1)
  );
}

export function toVoiceCommandDisplayTranscript(
  input: string,
  options: {
    countryAliases?: string[];
    hasCountryContext?: boolean;
    isStandbyMode: boolean;
  },
) {
  const normalizedInput = normalizeVoiceCommand(input);

  if (!normalizedInput) {
    return input;
  }

  if (isContextualVoiceCommandAlias(normalizedInput)) {
    return options.isStandbyMode ? "하이 보니" : "바이 보니";
  }

  if (options.isStandbyMode && isVoiceWakeCommand(normalizedInput)) {
    return "하이 보니";
  }

  if (isVoiceCloseCommand(normalizedInput)) {
    return "바이 보니";
  }

  return normalizeVoiceChatTranscript(input, {
    countryAliases: options.countryAliases,
    hasCountryContext: options.hasCountryContext,
  });
}

export function playVoiceModeSound(src: string, volume = 0.8) {
  if (typeof window === "undefined") {
    return;
  }

  const audio = new Audio(src);
  audio.volume = volume;
  void audio.play().catch(() => {
    // Ignore playback failures caused by browser autoplay restrictions.
  });
}
