import {
  COUNTRY_ISSUES,
  COUNTRY_NAME_KO,
} from "@/features/main/components/globe.constants";
import type { IssueData } from "@/features/main/components/globe.types";
import type {
  ChatIntent,
  ChatIntentDetector,
  CountryCatalogItem,
  DetectChatIntentOptions,
  IssueMatchResult,
} from "@/features/main/components/chatbot/chatbot.intent.types";
import {
  hasCurrentIssueReference,
  hasSubIssueIntent,
  parseOrdinalIndex,
} from "@/features/main/components/chatbot/chatbot.reference-resolver";

const COUNTRY_ALIAS_OVERRIDES: Record<string, string[]> = {
  KOR: ["한국", "남한", "코리아"],
  USA: ["미국", "usa", "us", "america", "unitedstates"],
  JPN: ["일본", "japan"],
  ARE: ["아랍", "아랍에미리트", "uae", "emirates", "unitedarabemirates"],
};

const COUNTRY_REFERENCE_REGEX = /(그\s*나라|해당\s*나라|이\s*나라|이\s*국가)/;
const ISSUE_LIST_REGEX =
  /(이슈|목록|브리핑|현황|소식|뉴스|토픽|정세|국제\s*정세|정치|외교|안보|경제\s*동향|issue)/i;
const ISSUE_INTENT_REGEX =
  /(이슈|목록|브리핑|현황|소식|뉴스|토픽|정세|국제\s*정세|정치|외교|안보|경제\s*동향|issue|정보)/i;
const WEATHER_REGEX = /(날씨|기온|온도|비|눈|weather|forecast)/i;
const GREETING_REGEX =
  /^(ㅎㅇ|하이|hai|hi|hello|hey|안녕|안녕하세요|반가워|반가워요|반갑습니다)[!?.,~ㅋㅎ\s]*$/i;
const LOGOUT_REGEX = /(로그\s*아웃|logout|sign\s*out)/i;
const DISABLE_VOICE_MODE_REGEX =
  /(((음성|보이스|voice)\s*모드|마이크|음성\s*인식).*(꺼줘|꺼 줘|꺼|끄기|꺼라|중지|종료|멈춰|off)|(?:꺼줘|꺼 줘|꺼|끄기|중지|종료|멈춰).*((음성|보이스|voice)\s*모드|마이크|음성\s*인식))/i;
const CLEAR_CHAT_MESSAGES_REGEX =
  /((채팅|대화|메시지|챗)\s*(기록|내용|메시지)?\s*(지워줘|지워 줘|지워|삭제|초기화|비워줘|비워 줘|비워|clear))/i;
const CLOSE_MODAL_REGEX =
  /(^|\s)(지금\s*)?(창|모달|화면|팝업)?\s*(닫아줘|닫아 줘|닫아|닫기|꺼줘|꺼 줘|꺼|끄기)(\s|$)/i;
const PERSONAL_ISSUE_REGEX =
  /(개인\s*맞춤|맞춤\s*이슈|맞춤\s*뉴스|추천\s*이슈|personal)/i;
const WORLD_TOP_ISSUE_REGEX =
  /((전\s*세계|세계\s*적(?:인)?|세계|글로벌)\s*(top|톱|탑|주요|큰|핫한)?\s*(적인|적)?\s*(이슈|뉴스|토픽)|world\s*top|global\s*top)/i;
const DETAIL_NUMBER_REGEX = /(\d{1,2})\s*(번|번째)/;
const TRAILING_LOCATION_PARTICLE_REGEX =
  /(은|는|이|가|을|를|에|에서|의|쪽|지역)$/;
const FOLLOW_UP_TRAILING_LOCATION_PARTICLE_REGEX =
  /(은|는|이|가|을|를|에|에서|의|쪽|지역|도)$/;
const LEADING_FOLLOW_UP_PREFIX_REGEX =
  /^(그럼|그러면|그렇다면|그건|그거|이번엔|이번에는|그다음|다음은|다음으로)\s*/;
const HANGUL_JAMO_REGEX = /[ㄱ-ㅎㅏ-ㅣ]/;
const WEATHER_LOCATION_STOPWORDS = new Set([
  "날씨",
  "기온",
  "온도",
  "비",
  "눈",
  "weather",
  "forecast",
  "오늘",
  "지금",
  "내일",
  "모레",
  "이번주",
  "주말",
  "현재",
  "알려줘",
  "보여줘",
  "어때",
  "어때요",
  "궁금해",
  "좀",
]);

export function buildCountryCatalog(): CountryCatalogItem[] {
  return Object.entries(COUNTRY_ISSUES).map(([countryId, countryIssueData]) => {
    const countryName = COUNTRY_NAME_KO[countryId] ?? countryId;
    const normalizedName = countryName.replace(/\s+/g, "");
    const aliases = Array.from(
      new Set([
        countryName,
        normalizedName,
        countryId,
        countryId.toLowerCase(),
        ...(COUNTRY_ALIAS_OVERRIDES[countryId] ?? []),
      ]),
    );

    return {
      countryId,
      countryName,
      aliases,
      issues: countryIssueData.issues,
    };
  });
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
}

function extractQuotedText(input: string) {
  const quotedMatch = input.match(/["']([^"']+)["']/);
  return quotedMatch?.[1]?.trim() || null;
}

function cleanLocationCandidate(candidate: string | null) {
  if (!candidate) {
    return null;
  }

  const cleaned = candidate
    .trim()
    .replace(/\s+/g, " ")
    .replace(TRAILING_LOCATION_PARTICLE_REGEX, "");

  if (!cleaned) {
    return null;
  }

  if (HANGUL_JAMO_REGEX.test(cleaned)) {
    return null;
  }

  if (normalizeText(cleaned).length < 2) {
    return null;
  }

  if (WEATHER_LOCATION_STOPWORDS.has(cleaned.toLowerCase())) {
    return null;
  }

  if (WEATHER_REGEX.test(cleaned)) {
    return null;
  }

  return cleaned;
}

export function resolveCountryFromInput(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const normalizedInput = normalizeText(input);

  return (
    countryCatalog.find((country) =>
      country.aliases
        .slice()
        .sort((left, right) => right.length - left.length)
        .some((alias) => normalizedInput.includes(normalizeText(alias))),
    ) ?? null
  );
}

export function getCountryFromContext(
  activeCountryId: string | null | undefined,
  countryCatalogById: Map<string, CountryCatalogItem>,
) {
  if (!activeCountryId) {
    return null;
  }

  return countryCatalogById.get(activeCountryId) ?? null;
}

function extractWeatherLocation(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const resolvedCountry = resolveCountryFromInput(input, countryCatalog);
  if (resolvedCountry) {
    return resolvedCountry.countryName;
  }

  const patterns = [
    /([가-힣a-zA-Z\s]{2,30})\s*(?:의\s*)?(?:오늘|지금|내일|모레|이번주)?\s*(?:날씨|기온|온도|비|눈)/i,
    /([가-힣a-zA-Z\s]{2,30})(?:은|는|이|가|에서|의)\s*(?:오늘|지금|내일|모레|이번주)?\s*(?:날씨|기온|온도|비|눈)/i,
    /(?:날씨|기온|온도|비|눈)\s*(?:를|좀|정보|상황)?\s*(?:알려줘|보여줘|어때|궁금해)?\s*([가-힣a-zA-Z\s]{2,30})/i,
    /(?:weather|forecast)\s*(?:in|for)?\s*([a-zA-Z\s]{2,30})/i,
  ];

  for (const pattern of patterns) {
    const match = input.match(pattern);
    const cleaned = cleanLocationCandidate(match?.[1] ?? null);
    if (cleaned) {
      return cleaned;
    }
  }

  return null;
}

function extractWeatherLocationFromFollowUp(input: string) {
  const quotedText = extractQuotedText(input);
  const cleanedQuotedText = cleanLocationCandidate(quotedText);
  if (cleanedQuotedText) {
    return cleanedQuotedText;
  }

  const normalizedInput = input
    .trim()
    .replace(LEADING_FOLLOW_UP_PREFIX_REGEX, "")
    .replace(/[?!.,]+$/g, "")
    .replace(FOLLOW_UP_TRAILING_LOCATION_PARTICLE_REGEX, "")
    .trim();

  return cleanLocationCandidate(normalizedInput);
}

function getExplicitIssueReference(input: string) {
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

  const normalizedInput = normalizeText(input);
  let bestMatch: IssueData | null = null;
  let bestScore = 0;

  for (const [index, issue] of issues.entries()) {
    const normalizedTitle = normalizeText(issue.title);
    if (normalizedTitle && normalizedInput.includes(normalizedTitle)) {
      return {
        issue,
        issueNumber: index + 1,
        referenceType: "title",
        matchedTitle: issue.title,
      };
    }

    const tokenScore = issue.title
      .split(/\s+/)
      .map((token) => normalizeText(token))
      .filter((token) => token.length >= 2)
      .reduce((score, token) => {
        if (normalizedInput.includes(token)) {
          return score + token.length;
        }
        return score;
      }, 0);

    if (tokenScore > bestScore) {
      bestScore = tokenScore;
      bestMatch = issue;
    }
  }

  if (!bestMatch || bestScore < 2) {
    return {
      issue: null,
      issueNumber: null,
      referenceType: "none",
      matchedTitle: null,
    };
  }

  return {
    issue: bestMatch,
    issueNumber: issues.findIndex((issue) => issue.id === bestMatch.id) + 1,
    referenceType: "title",
    matchedTitle: bestMatch.title,
  };
}

function isWeatherIntent(input: string) {
  return WEATHER_REGEX.test(input);
}

function isGreetingIntent(input: string) {
  return GREETING_REGEX.test(input.trim());
}

function isCloseModalIntent(input: string) {
  return CLOSE_MODAL_REGEX.test(input.trim());
}

function isLogoutIntent(input: string) {
  return LOGOUT_REGEX.test(input.trim());
}

function isDisableVoiceModeIntent(input: string) {
  return DISABLE_VOICE_MODE_REGEX.test(input.trim());
}

function isClearChatMessagesIntent(input: string) {
  return CLEAR_CHAT_MESSAGES_REGEX.test(input.trim());
}

function isPersonalIssueIntent(input: string) {
  return PERSONAL_ISSUE_REGEX.test(input);
}

function isWorldTopIssueIntent(input: string) {
  return WORLD_TOP_ISSUE_REGEX.test(input);
}

function isIssueListIntent(input: string) {
  return /(궁금|정보|이슈|목록|브리핑|현황|정세|정치|외교|안보|동향|무슨|뭐가|보여|알려)/.test(
    input,
  );
}

function hasExplicitIssueIntent(input: string) {
  return ISSUE_INTENT_REGEX.test(input);
}

function hasIssueContextIntent(
  input: string,
  hasResolvedCountry: boolean,
  hasContextualCountry: boolean,
) {
  return (
    hasResolvedCountry ||
    hasContextualCountry ||
    COUNTRY_REFERENCE_REGEX.test(input) ||
    ISSUE_LIST_REGEX.test(input) ||
    DETAIL_NUMBER_REGEX.test(input) ||
    parseOrdinalIndex(input) !== null ||
    hasCurrentIssueReference(input)
  );
}

function getSelectedIssueFromContext(
  options: DetectChatIntentOptions,
  country: CountryCatalogItem | null,
) {
  const selectedIssueId = options.context?.selectedIssue?.issueId ?? null;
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

function isSubIssueDetailReference(input: string) {
  return hasSubIssueIntent(input) && parseOrdinalIndex(input) !== null;
}

export function detectChatIntent(
  input: string,
  options: DetectChatIntentOptions,
): ChatIntent {
  const trimmedInput = input.trim();
  const resolvedCountry = resolveCountryFromInput(
    trimmedInput,
    options.countryCatalog,
  );
  const contextualCountry =
    resolvedCountry ??
    getCountryFromContext(
      options.context?.selectedCountry?.countryId ?? options.activeCountryId,
      options.countryCatalogById,
    );

  if (isGreetingIntent(trimmedInput)) {
    return {
      type: "GREETING",
      rawInput: trimmedInput,
    };
  }

  if (isLogoutIntent(trimmedInput)) {
    return {
      type: "LOGOUT",
      rawInput: trimmedInput,
    };
  }

  if (isDisableVoiceModeIntent(trimmedInput)) {
    return {
      type: "DISABLE_VOICE_MODE",
      rawInput: trimmedInput,
    };
  }

  if (isClearChatMessagesIntent(trimmedInput)) {
    return {
      type: "CLEAR_CHAT_MESSAGES",
      rawInput: trimmedInput,
    };
  }

  if (isCloseModalIntent(trimmedInput)) {
    return {
      type: "CLOSE_MODAL",
      rawInput: trimmedInput,
    };
  }

  if (isPersonalIssueIntent(trimmedInput)) {
    return {
      type: "PERSONAL_ISSUE",
      rawInput: trimmedInput,
    };
  }

  if (isWorldTopIssueIntent(trimmedInput)) {
    return {
      type: "WORLD_TOP_ISSUE",
      rawInput: trimmedInput,
    };
  }

  if (isWeatherIntent(trimmedInput)) {
    if (hasExplicitIssueIntent(trimmedInput)) {
      const explicitReference = getExplicitIssueReference(trimmedInput);

      if (contextualCountry) {
        const matchedIssue = resolveIssueFromInput(
          trimmedInput,
          contextualCountry.issues,
        );

        if (
          explicitReference.referenceType !== "none" ||
          matchedIssue.referenceType === "title"
        ) {
          return {
            type: "COUNTRY_ISSUE_DETAIL",
            rawInput: trimmedInput,
            country: contextualCountry,
            issue: matchedIssue.issue,
            issueNumber: matchedIssue.issueNumber,
            referenceType:
              matchedIssue.referenceType !== "none"
                ? matchedIssue.referenceType
                : explicitReference.referenceType,
            requestedIssueName:
              matchedIssue.matchedTitle ?? explicitReference.requestedIssueName,
          };
        }

        return {
          type: "COUNTRY_ISSUE_LIST",
          rawInput: trimmedInput,
          country: contextualCountry,
        };
      }
    }

    const locationName = extractWeatherLocation(
      trimmedInput,
      options.countryCatalog,
    );

    return {
      type: "WEATHER",
      rawInput: trimmedInput,
      locationName,
      needsLocation: locationName === null,
    };
  }

  if (
    options.previousIntentType === "WEATHER" &&
    !isPersonalIssueIntent(trimmedInput) &&
    !isWorldTopIssueIntent(trimmedInput) &&
    !hasExplicitIssueIntent(trimmedInput)
  ) {
    const locationName =
      extractWeatherLocation(trimmedInput, options.countryCatalog) ??
      extractWeatherLocationFromFollowUp(trimmedInput);

    if (locationName) {
      return {
        type: "WEATHER",
        rawInput: trimmedInput,
        locationName,
        needsLocation: false,
      };
    }
  }

  if (hasSubIssueIntent(trimmedInput)) {
    if (!contextualCountry) {
      return {
        type: "SUB_ISSUE_LIST",
        rawInput: trimmedInput,
        country: null,
        issue: null,
        issueNumber: null,
      };
    }

    const matchedIssue = resolveIssueFromInput(
      trimmedInput,
      contextualCountry.issues,
    );
    const contextualIssue = getSelectedIssueFromContext(
      options,
      contextualCountry,
    );
    const isSubIssueDetail = isSubIssueDetailReference(trimmedInput);
    const issue = isSubIssueDetail
      ? (contextualIssue.issue ?? matchedIssue.issue)
      : (matchedIssue.issue ?? contextualIssue.issue);
    const issueNumber = isSubIssueDetail
      ? (contextualIssue.issueNumber ?? matchedIssue.issueNumber)
      : (matchedIssue.issueNumber ?? contextualIssue.issueNumber);

    if (isSubIssueDetail) {
      const subIssueNumber = parseOrdinalIndex(trimmedInput);
      const subIssue =
        subIssueNumber !== null
          ? (issue?.subIssues[subIssueNumber - 1] ?? null)
          : null;

      return {
        type: "SUB_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: contextualCountry,
        issue,
        issueNumber,
        subIssue,
        subIssueNumber,
        referenceType: subIssueNumber !== null ? "number" : "none",
      };
    }

    return {
      type: "SUB_ISSUE_LIST",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue,
      issueNumber,
    };
  }

  if (
    hasIssueContextIntent(
      trimmedInput,
      Boolean(resolvedCountry),
      Boolean(contextualCountry),
    )
  ) {
    const explicitReference = getExplicitIssueReference(trimmedInput);

    if (contextualCountry) {
      const matchedIssue = resolveIssueFromInput(
        trimmedInput,
        contextualCountry.issues,
      );

      if (
        explicitReference.referenceType !== "none" ||
        matchedIssue.referenceType === "title"
      ) {
        return {
          type: "COUNTRY_ISSUE_DETAIL",
          rawInput: trimmedInput,
          country: contextualCountry,
          issue: matchedIssue.issue,
          issueNumber: matchedIssue.issueNumber,
          referenceType:
            matchedIssue.referenceType !== "none"
              ? matchedIssue.referenceType
              : explicitReference.referenceType,
          requestedIssueName:
            matchedIssue.matchedTitle ?? explicitReference.requestedIssueName,
        };
      }

      if (resolvedCountry || isIssueListIntent(trimmedInput)) {
        return {
          type: "COUNTRY_ISSUE_LIST",
          rawInput: trimmedInput,
          country: contextualCountry,
        };
      }
    }

    if (explicitReference.referenceType !== "none") {
      return {
        type: "COUNTRY_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: null,
        issue: null,
        issueNumber: explicitReference.issueNumber,
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
      };
    }

    if (isIssueListIntent(trimmedInput)) {
      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput: trimmedInput,
        country: null,
      };
    }
  }

  return {
    type: "UNKNOWN",
    rawInput: trimmedInput,
  };
}

export const keywordIntentDetector: ChatIntentDetector = {
  detect: detectChatIntent,
};
