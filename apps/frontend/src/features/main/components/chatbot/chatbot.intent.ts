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
const QA_TRIGGER_REGEX =
  /(왜|why|왤캐|왤케|왜\s*이렇게|왜\s*이리|와\s*중요|이유|reason|원인|배경|영향|전망|차이|difference|비교|compare|설명|explain|해석|의미|meaning|중요|핵심|어떻게\s*봐|how|what|어떤\s*영향|뭐가\s*문제|무슨\s*뜻)/i;
const GENERAL_QA_TRIGGER_REGEX =
  /(왜|why|이유|reason|원리|원인|어떻게|how|무엇|what|뭐야|뭐지|차이|difference|비교|compare|설명|explain|뜻|의미|meaning|궁금|일까|걸까|생겨|만들어|동그란|둥근)/i;
const WEATHER_QA_SUBJECT_REGEX =
  /(날씨|기온|온도|비|눈|강수|습도|바람|풍속|체감|춥|추워|추운|덥|더워|더운|기후|남극|북극|antarctica|arctic|weather|forecast)/i;
const ISSUE_QA_SUBJECT_REGEX =
  /(이게|이개|이거|그게|그개|그거|이\s*이슈|그\s*이슈|해당\s*이슈|현재\s*이슈|이슈|문제|항목|정세|국제\s*정세|정치|외교|안보|경제|국채|금리|환율|수급|정책|영향|전망|배경|원인|중요|issue|news|topic)/i;
const LIVE_OR_FINANCE_QA_REGEX =
  /((주식|주가|코인|비트코인|가상자산|토큰|환율|실시간|최신|오늘|어제|내일|최근|지금|뉴스|대우건설|삼성전자|테슬라|엔비디아).*(왜|하락|상승|떨어|오르|급등|급락|전망|알아|어때)|(?:왜|하락|상승|떨어|오르|급등|급락|전망|알아|어때).*(주식|주가|코인|비트코인|가상자산|토큰|환율|실시간|최신|오늘|어제|내일|최근|지금|뉴스|대우건설|삼성전자|테슬라|엔비디아))/i;
const GREETING_REGEX =
  /^(ㅎㅇ|하이|hai|hi|hello|hey|안녕|안녕하세요|반가워|반가워요|반갑습니다)[!?.,~ㅋㅎ\s]*$/i;
const LOGOUT_REGEX = /(로그\s*아웃|logout|sign\s*out)/i;
const DISABLE_VOICE_MODE_REGEX =
  /(((음성|보이스|voice)\s*모드|마이크|음성\s*인식).*(꺼줘|꺼 줘|꺼|끄기|꺼라|중지|종료|멈춰|off)|(?:꺼줘|꺼 줘|꺼|끄기|중지|종료|멈춰).*((음성|보이스|voice)\s*모드|마이크|음성\s*인식))/i;
const CLEAR_CHAT_MESSAGES_REGEX =
  /((채팅|대화|메시지|챗)\s*(기록|내용|메시지)?\s*(지워줘|지워 줘|지워|삭제|초기화|비워줘|비워 줘|비워|clear))/i;
const MAP_VIEW_REGEX =
  /((구글\s*)?(지도|맵|map)\s*(로|으로)?\s*(보기|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환)|(?:보기|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환).*(구글\s*)?(지도|맵|map))/i;
const GLOBE_VIEW_REGEX =
  /((3d\s*)?(지구본|글로브|globe)\s*(로|으로)?\s*(보기|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환|돌아가|돌려줘)|(?:보기|보여줘|보여 줘|열어줘|열어 줘|켜줘|켜 줘|전환|바꿔줘|바꿔 줘|변환|돌아가|돌려줘).*(3d\s*)?(지구본|글로브|globe))/i;
const SCREEN_CONTEXT_REGEX =
  /((이게|이개|이거|그게|그개|그거|여기|여긴|여기는|여기가|이\s*화면|현재\s*화면|지금\s*화면|이\s*페이지|현재\s*페이지|지금\s*페이지)\s*(뭐야|뭐임|뭔데|뭐지|어디야|어디임|어딘데|어디지|무슨\s*(화면|페이지|곳|장소)(이야|임)?|어떤\s*(화면|페이지|곳|장소)(이야|임)?|설명|설명해줘|설명\s*해줘|알려줘)|^(뭐야|뭐임|뭔데|뭐지|어디야|어디임|어딘데|어디지|어디\s*(보고\s*있어|보는\s*중이야|보는\s*거야)|무슨\s*(화면|페이지|곳|장소)(이야|임)?|어떤\s*(화면|페이지|곳|장소)(이야|임)?)\??$)/i;
const CLOSE_MODAL_REGEX =
  /(^|\s)(지금\s*)?(창|모달|화면|팝업)?\s*(닫아줘|닫아 줘|닫아|닫기|꺼줘|꺼 줘|꺼|끄기)(\s|$)/i;
const PERSONAL_ISSUE_REGEX =
  /(개인\s*맞춤|맞춤\s*이슈|맞춤\s*뉴스|추천\s*이슈|personal)/i;
const WORLD_TOP_ISSUE_REGEX =
  /((전\s*세계|세계\s*적(?:인)?|세계|글로벌)\s*(top|톱|탑|주요|큰|핫한)?\s*(적인|적)?\s*(이슈|뉴스|토픽)|world\s*top|global\s*top)/i;
const DETAIL_NUMBER_REGEX = /(\d{1,2})\s*(번|번째)/;
const ISSUE_DATE_TEXT_REGEX =
  /(다음\s*주|내주|내일|모레|어제|어저께|그제|그저께|지난\s*주|저번\s*주|일주일\s*전|1\s*주\s*전|지난\s*달|저번\s*달|20\d{2}[-./년\s]+\d{1,2}[-./월\s]+\d{1,2}일?|\d{1,2}월\s*\d{1,2}일)/;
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
  "번",
  "번째",
];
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
  "아까",
  "방금",
  "이전",
  "전에",
  "비교",
  "차이",
  "왜",
  "이유",
  "원인",
  "배경",
  "영향",
  "전망",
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
  return resolveCountriesFromInput(input, countryCatalog)[0] ?? null;
}

export function resolveCountriesFromInput(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const normalizedInput = normalizeText(input);
  const matchedCountries = countryCatalog
    .map((country) => {
      const bestAliasMatch = country.aliases
        .slice()
        .sort((left, right) => right.length - left.length)
        .reduce<{
          index: number;
          aliasLength: number;
        } | null>((bestMatch, alias) => {
          const normalizedAlias = normalizeText(alias);
          if (normalizedAlias.length < 2) {
            return bestMatch;
          }

          const index = normalizedInput.indexOf(normalizedAlias);
          if (index < 0) {
            return bestMatch;
          }

          if (
            !bestMatch ||
            index < bestMatch.index ||
            (index === bestMatch.index &&
              normalizedAlias.length > bestMatch.aliasLength)
          ) {
            return {
              index,
              aliasLength: normalizedAlias.length,
            };
          }

          return bestMatch;
        }, null);

      return bestAliasMatch
        ? {
            country,
            index: bestAliasMatch.index,
            aliasLength: bestAliasMatch.aliasLength,
          }
        : null;
    })
    .filter(
      (
        match,
      ): match is {
        country: CountryCatalogItem;
        index: number;
        aliasLength: number;
      } => match !== null,
    )
    .sort(
      (left, right) =>
        left.index - right.index || right.aliasLength - left.aliasLength,
    );

  return matchedCountries.map((match) => match.country);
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
    /([0-9가-힣a-zA-Z\s]{2,30})\s*(?:의\s*)?(?:오늘|지금|내일|모레|이번주)?\s*(?:날씨|기온|온도|비|눈)/i,
    /([0-9가-힣a-zA-Z\s]{2,30})(?:은|는|이|가|에서|의)\s*(?:오늘|지금|내일|모레|이번주)?\s*(?:날씨|기온|온도|비|눈)/i,
    /(?:날씨|기온|온도|비|눈)\s*(?:를|좀|정보|상황)?\s*(?:알려줘|보여줘|어때|궁금해)?\s*([0-9가-힣a-zA-Z\s]{2,30})/i,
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

function extractWeatherQaComparisonLocation(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const resolvedCountry = resolveCountryFromInput(input, countryCatalog);
  if (
    resolvedCountry &&
    !/(아까|방금|이전|전에|방금\s*본|아까\s*본)/.test(input)
  ) {
    return resolvedCountry.countryName;
  }

  const quotedText = extractQuotedText(input);
  const cleanedQuotedText = cleanLocationCandidate(quotedText);
  if (cleanedQuotedText) {
    return cleanedQuotedText;
  }

  const normalizedInput = input
    .replace(/(아까|방금|이전|전에|최근|조회한|본|봤던)/g, " ")
    .replace(
      /(여기|여긴|여기도|여기요|현재\s*위치|지금\s*여기|이곳|이쪽|날씨|기온|온도|비|눈|강수|습도|바람|풍속|체감|기후|왜|왤캐|왤케|이유|원인|배경|영향|전망|설명|추워|추운|춥|더워|더운|덥|비교|차이|보다|랑|하고|와|과|은|는|이|가|을|를|해줘|알려줘|설명해줘|보여줘)/g,
      " ",
    )
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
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

function extractIssueDateText(input: string) {
  const match = input.match(ISSUE_DATE_TEXT_REGEX);
  return match?.[0]?.replace(/\s+/g, " ").trim() ?? null;
}

function extractUnsupportedCountryNamesFromIssueRequest(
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

  const subjectWithoutOrdinal = subject
    .replace(/\d{1,2}\s*(번|번째)\s*$/g, "")
    .trim();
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

  if (
    !hasKnownCountry &&
    !hasCountryPossessive &&
    !hasCountryConnector &&
    !isSingleBareSubject
  ) {
    return [];
  }

  let remainder = normalizeText(
    subject
      .replace(ISSUE_DATE_TEXT_REGEX, " ")
      .replace(/\d{1,2}\s*(번|번째)/g, " "),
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

function isMapViewIntent(input: string) {
  return MAP_VIEW_REGEX.test(input.trim());
}

function isGlobeViewIntent(input: string) {
  return GLOBE_VIEW_REGEX.test(input.trim());
}

function isScreenContextIntent(input: string) {
  return SCREEN_CONTEXT_REGEX.test(input.trim());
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

function resolveIssueByTitleAcrossCountries(
  input: string,
  countryCatalog: CountryCatalogItem[],
) {
  const normalizedInput = normalizeText(input);
  let bestMatch: {
    country: CountryCatalogItem;
    issue: IssueData;
    issueNumber: number;
    score: number;
  } | null = null;

  for (const country of countryCatalog) {
    for (const [index, issue] of country.issues.entries()) {
      const normalizedTitle = normalizeText(issue.title);
      if (normalizedTitle && normalizedInput.includes(normalizedTitle)) {
        return {
          country,
          issue,
          issueNumber: index + 1,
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

      if (!bestMatch || tokenScore > bestMatch.score) {
        bestMatch = {
          country,
          issue,
          issueNumber: index + 1,
          score: tokenScore,
        };
      }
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

function getSelectedSubIssueFromContext(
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

function isWeatherQaQuestion(input: string) {
  return QA_TRIGGER_REGEX.test(input) && WEATHER_QA_SUBJECT_REGEX.test(input);
}

function isGeneralQaQuestion(input: string) {
  return (
    GENERAL_QA_TRIGGER_REGEX.test(input) &&
    !LIVE_OR_FINANCE_QA_REGEX.test(input)
  );
}

function isIssueQaQuestion(
  input: string,
  hasContextualIssue: boolean,
  hasResolvedIssue: boolean,
  hasContextualCountry: boolean,
) {
  if (!QA_TRIGGER_REGEX.test(input)) {
    return false;
  }

  return (
    hasContextualIssue ||
    hasResolvedIssue ||
    hasContextualCountry ||
    ISSUE_QA_SUBJECT_REGEX.test(input)
  );
}

function isSubIssueDetailReference(input: string) {
  return hasSubIssueIntent(input) && parseOrdinalIndex(input) !== null;
}

export function detectChatIntent(
  input: string,
  options: DetectChatIntentOptions,
): ChatIntent {
  const trimmedInput = input.trim();
  const resolvedCountries = resolveCountriesFromInput(
    trimmedInput,
    options.countryCatalog,
  );
  const hasMultipleResolvedCountries = resolvedCountries.length >= 2;
  const resolvedCountry = resolvedCountries[0] ?? null;
  const contextualCountry = hasMultipleResolvedCountries
    ? null
    : (resolvedCountry ??
      getCountryFromContext(
        options.context?.selectedCountry?.countryId ?? options.activeCountryId,
        options.countryCatalogById,
      ));
  const issueDateText = extractIssueDateText(trimmedInput);
  const unsupportedCountryNames =
    extractUnsupportedCountryNamesFromIssueRequest(
      trimmedInput,
      options.countryCatalog,
      resolvedCountries,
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

  if (isMapViewIntent(trimmedInput)) {
    return {
      type: "MAP_VIEW",
      rawInput: trimmedInput,
    };
  }

  if (isGlobeViewIntent(trimmedInput)) {
    return {
      type: "GLOBE_VIEW",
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

  if (unsupportedCountryNames.length > 0) {
    const explicitReference = getExplicitIssueReference(trimmedInput);

    if (explicitReference.referenceType !== "none") {
      return {
        type: "COUNTRY_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: resolvedCountries,
        unsupportedCountryNames,
        dateText: issueDateText,
        issue: null,
        issueNumber: explicitReference.issueNumber,
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
      };
    }

    return {
      type: "COUNTRY_ISSUE_LIST",
      rawInput: trimmedInput,
      country: null,
      candidateCountries: resolvedCountries,
      unsupportedCountryNames,
      dateText: issueDateText,
    };
  }

  if (hasMultipleResolvedCountries) {
    const explicitReference = getExplicitIssueReference(trimmedInput);
    const hasCountryIssueRequest =
      hasExplicitIssueIntent(trimmedInput) ||
      explicitReference.referenceType !== "none" ||
      (isIssueListIntent(trimmedInput) && !isWeatherIntent(trimmedInput));

    if (hasCountryIssueRequest) {
      if (explicitReference.referenceType !== "none") {
        return {
          type: "COUNTRY_ISSUE_DETAIL",
          rawInput: trimmedInput,
          country: null,
          candidateCountries: resolvedCountries,
          unsupportedCountryNames: [],
          dateText: issueDateText,
          issue: null,
          issueNumber: explicitReference.issueNumber,
          referenceType: explicitReference.referenceType,
          requestedIssueName: explicitReference.requestedIssueName,
        };
      }

      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: resolvedCountries,
        unsupportedCountryNames: [],
        dateText: issueDateText,
      };
    }
  }

  if (isWeatherQaQuestion(trimmedInput)) {
    return {
      type: "WEATHER_QA",
      rawInput: trimmedInput,
      comparisonLocationName: extractWeatherQaComparisonLocation(
        trimmedInput,
        options.countryCatalog,
      ),
    };
  }

  const contextualIssue = getSelectedIssueFromContext(
    options,
    contextualCountry,
  );
  const matchedIssueForQa = contextualCountry
    ? resolveIssueFromInput(trimmedInput, contextualCountry.issues)
    : null;
  const matchedCatalogIssueForQa =
    matchedIssueForQa?.issue || contextualIssue.issue
      ? null
      : resolveIssueByTitleAcrossCountries(
          trimmedInput,
          options.countryCatalog,
        );

  if (
    isIssueQaQuestion(
      trimmedInput,
      Boolean(contextualIssue.issue),
      Boolean(matchedIssueForQa?.issue ?? matchedCatalogIssueForQa?.issue),
      Boolean(contextualCountry ?? matchedCatalogIssueForQa?.country),
    )
  ) {
    const country =
      contextualCountry ?? matchedCatalogIssueForQa?.country ?? null;
    const issue =
      matchedIssueForQa?.issue ??
      contextualIssue.issue ??
      matchedCatalogIssueForQa?.issue ??
      null;
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country,
      issue,
      subIssue: getSelectedSubIssueFromContext(options, issue),
    };
  }

  if (isScreenContextIntent(trimmedInput)) {
    return {
      type: "SCREEN_CONTEXT",
      rawInput: trimmedInput,
    };
  }

  if (isGeneralQaQuestion(trimmedInput)) {
    return {
      type: "GENERAL_QA",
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
            candidateCountries: [],
            unsupportedCountryNames: [],
            dateText: issueDateText,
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
          candidateCountries: [],
          unsupportedCountryNames: [],
          dateText: issueDateText,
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
          candidateCountries: [],
          unsupportedCountryNames: [],
          dateText: issueDateText,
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
          candidateCountries: [],
          unsupportedCountryNames: [],
          dateText: issueDateText,
        };
      }
    }

    if (explicitReference.referenceType !== "none") {
      return {
        type: "COUNTRY_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: null,
        candidateCountries: hasMultipleResolvedCountries
          ? resolvedCountries
          : [],
        unsupportedCountryNames: [],
        dateText: issueDateText,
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
        candidateCountries: hasMultipleResolvedCountries
          ? resolvedCountries
          : [],
        unsupportedCountryNames: [],
        dateText: issueDateText,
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
