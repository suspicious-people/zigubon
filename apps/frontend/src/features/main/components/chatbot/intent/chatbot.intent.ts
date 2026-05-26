import type {
  ChatIntent,
  ChatIntentDetector,
  DetectChatIntentOptions,
  IssueQaMode,
} from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  hasSubIssueIntent,
  parseOrdinalIndex,
} from "@/features/main/components/chatbot/intent/chatbot.reference-resolver";
import { detectCommandIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.command";
import {
  getCountryFromContext,
  resolveCountriesFromInput,
  resolveCountryFromInput,
} from "@/features/main/components/chatbot/intent/chatbot.intent.country";
import {
  extractIssueDateText,
  extractUnsupportedCountryNamesFromIssueRequest,
  getExplicitIssueReference,
  getSelectedIssueFromContext,
  getSelectedSubIssueFromContext,
  hasExplicitIssueIntent,
  hasIssueContextIntent,
  hasSubIssueNavigationContext,
  isBareCountryIssueListRequest,
  isContextualIssueIdentityQuestion,
  isIssueCapabilityQuestion,
  isIssueListIntent,
  isIssueQaQuestion,
  isSubIssueBackIntent,
  isSubIssueDetailReference,
  resolveIssueByTitleAcrossCountries,
  resolveIssueFromInput,
  shouldResolveBareOrdinalAsSubIssue,
} from "@/features/main/components/chatbot/intent/chatbot.intent.issue";
import {
  extractWeatherLocation,
  extractWeatherLocationFromFollowUp,
  extractWeatherQaComparisonLocation,
  hasWeatherDateReference,
  isWeatherIntent,
  isWeatherLocationFollowUpRequest,
  isWeatherQaQuestion,
} from "@/features/main/components/chatbot/intent/chatbot.intent.weather";
import { resolveWeatherDateRequest } from "@/features/weather/date-utils";
import {
  GENERAL_QA_TRIGGER_REGEX,
  ISSUE_CONTEXT_REFERENCE_REGEX,
  LIVE_OR_FINANCE_QA_REGEX,
  PERSONAL_ISSUE_REGEX,
  SCREEN_CONTEXT_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";

export { isIssueCapabilityQuestion } from "@/features/main/components/chatbot/intent/chatbot.intent.issue";

function isScreenContextIntent(input: string) {
  return SCREEN_CONTEXT_REGEX.test(input.trim());
}

function isPersonalIssueIntent(input: string) {
  return PERSONAL_ISSUE_REGEX.test(input);
}

function normalizePersonalizedMorningTypo(input: string) {
  return input.replace(/내일\s*아침\s*(예약|요약)?/g, "내 맞춤 요약");
}

function stripLeadingVoiceInvocation(input: string) {
  const strippedInput = input
    .replace(
      /^\s*(보니\s*야|보니\s*와|하이\s*보니|하이보니|언니\s*야|아이보리)\s*/i,
      "",
    )
    .trim();

  return strippedInput || input;
}

const JAPAN_MINUTE_VOICE_TYPO_REGEX =
  /(^|[^가-힣0-9])(?:1\s*분|일\s*분)(?=\s*(?:이슈|뉴스|목록|브리핑|현황|소식|정세|정치|외교|안보|동향|반응|관점|시각|입장|대응|보여|알려|열어|가자|가\s*보자|보고\s*싶어|로|으로|에서|에서는|은|는|$|[?!.,~]))/g;
const JAPAN_FIRST_VOICE_TYPO_REGEX =
  /^(\s*(?:보니야|하이\s*보니|하이보니|언니야)?\s*)일\s*번(?=\s*(?:이슈|뉴스|목록|브리핑|현황|소식|정세|정치|외교|안보|동향|반응|관점|시각|입장|대응|보여|알려|열어|가자|가\s*보자|보고\s*싶어|로|으로|에서|에서는|은|는|$|[?!.,~]))/;

function normalizeCountryNameVoiceTypos(
  input: string,
  hasCountryContext: boolean,
) {
  const minuteNormalized = input.replace(
    JAPAN_MINUTE_VOICE_TYPO_REGEX,
    "$1일본",
  );

  if (hasCountryContext) {
    return minuteNormalized;
  }

  return minuteNormalized.replace(JAPAN_FIRST_VOICE_TYPO_REGEX, "$1일본");
}

function isGeneralQaQuestion(input: string) {
  return (
    GENERAL_QA_TRIGGER_REGEX.test(input) &&
    !isWeatherIntent(input) &&
    !LIVE_OR_FINANCE_QA_REGEX.test(input)
  );
}

function isWeatherCapabilityHelpQuestion(input: string) {
  return (
    /(날씨|기온|온도)/.test(input) &&
    /(어떻게|뭐라고|무엇을|예시|질문|물어|사용|써)/.test(input)
  );
}

function isContextualIssueVideoRequest(input: string) {
  return (
    /(이슈|문제|항목|사안|내용)/.test(input) &&
    /(관련|대한|영상|동영상|비디오|유튜브|youtube)/i.test(input)
  );
}

function isPersonalizedIssueQaRequest(input: string) {
  return /((나|내|나에게|내게|나한테|사용자|개인|맞춤).*(영향|입장|관점|맞춤\s*요약|요약|해석|의미|중요|관련)|(영향|입장|관점|맞춤\s*요약|요약).*(나|내|나에게|내게|나한테|사용자|개인|맞춤))/.test(
    input,
  );
}

const ISSUE_PERSPECTIVE_REQUEST_REGEX =
  /(반응|관점|시각|입장|대응|어떻게\s*(봐|보는|생각)|에서는|에선)/;
const ISSUE_PERSPECTIVE_GUIDE_REQUEST_REGEX =
  /((각국|국가별|나라별|여러\s*나라|다른\s*나라).*(반응|관점|시각|입장|대응)|(반응|관점|시각|입장|대응).*(명령어|예시|지원|나라|국가|목록)|(지원\s*(국가|나라)|국가\s*목록|나라\s*목록).*(보기|보여|알려|목록|리스트)?)/;
const ISSUE_BACKGROUND_REQUEST_REGEX = /(배경|원인|왜|이유|전개|일어난)/;
const ISSUE_VIDEO_REQUEST_REGEX =
  /((?:이슈\s*)?관련\s*(영상|동영상|비디오|유튜브|youtube)\s*$|(관련|추천|이슈|해당\s*이슈|이\s*이슈|그\s*이슈).*(영상|동영상|비디오|유튜브|youtube).*(보여줘|보여\s*줘|보여줄래|보여\s*줄래|열어줘|열어\s*줘|열어줄래|열어\s*줄래|찾아줘|찾아\s*줘|찾아줄래|찾아\s*줄래|틀어줘|틀어\s*줘|틀어줄래|틀어\s*줄래|재생해줘|재생해\s*줘|재생해줄래|재생해\s*줄래|추천해줘|추천해\s*줘|추천해줄래|추천해\s*줄래|목록|리스트|더보기|더\s*보기)|(?:영상|동영상|비디오|유튜브|youtube).*(관련|추천|이슈|해당\s*이슈|이\s*이슈|그\s*이슈).*(보여줘|보여\s*줘|보여줄래|보여\s*줄래|열어줘|열어\s*줘|열어줄래|열어\s*줄래|찾아줘|찾아\s*줘|찾아줄래|찾아\s*줄래|틀어줘|틀어\s*줘|틀어줄래|틀어\s*줄래|재생해줘|재생해\s*줘|재생해줄래|재생해\s*줄래|추천해줘|추천해\s*줘|추천해줄래|추천해\s*줄래|목록|리스트|더보기|더\s*보기)|(?:영상|동영상|비디오|유튜브|youtube).*(보여줘|보여\s*줘|보여줄래|보여\s*줄래|열어줘|열어\s*줘|열어줄래|열어\s*줄래|찾아줘|찾아\s*줘|찾아줄래|찾아\s*줄래|틀어줘|틀어\s*줘|틀어줄래|틀어\s*줄래|재생해줘|재생해\s*줘|재생해줄래|재생해\s*줄래|추천해줘|추천해\s*줘|추천해줄래|추천해\s*줄래|목록|리스트|더보기|더\s*보기))/i;

const TARGET_PERSPECTIVE_COUNTRIES = [
  {
    countryCode: "KOR",
    countryName: "대한민국",
    aliases: ["대한민국", "한국", "KOR"],
  },
  {
    countryCode: "USA",
    countryName: "미국",
    aliases: ["미국", "USA", "US", "미국에서", "미국에서는"],
  },
  {
    countryCode: "JPN",
    countryName: "일본",
    aliases: ["일본", "JPN", "일본에서", "일본에서는"],
  },
  {
    countryCode: "SAU",
    countryName: "사우디아라비아",
    aliases: ["사우디", "사우디아라비아", "SAU"],
  },
  {
    countryCode: "CHN",
    countryName: "중국",
    aliases: ["중국", "CHN", "중국에서", "중국에서는"],
  },
  {
    countryCode: "TWN",
    countryName: "대만",
    aliases: ["대만", "TWN", "대만에서", "대만에서는"],
  },
  { countryCode: "PRK", countryName: "북한", aliases: ["북한", "PRK", "DPRK"] },
  { countryCode: "RUS", countryName: "러시아", aliases: ["러시아", "RUS"] },
  { countryCode: "IRN", countryName: "이란", aliases: ["이란", "IRN"] },
  { countryCode: "ISR", countryName: "이스라엘", aliases: ["이스라엘", "ISR"] },
  { countryCode: "NLD", countryName: "네덜란드", aliases: ["네덜란드", "NLD"] },
  { countryCode: "DEU", countryName: "독일", aliases: ["독일", "DEU"] },
  { countryCode: "FRA", countryName: "프랑스", aliases: ["프랑스", "FRA"] },
  { countryCode: "GBR", countryName: "영국", aliases: ["영국", "GBR", "UK"] },
  { countryCode: "IND", countryName: "인도", aliases: ["인도", "IND"] },
  { countryCode: "VNM", countryName: "베트남", aliases: ["베트남", "VNM"] },
  {
    countryCode: "ARG",
    countryName: "아르헨티나",
    aliases: ["아르헨티나", "ARG"],
  },
  {
    countryCode: "AUS",
    countryName: "호주",
    aliases: ["호주", "AUS", "Australia"],
  },
  {
    countryCode: "AUT",
    countryName: "오스트리아",
    aliases: ["오스트리아", "AUT"],
  },
  { countryCode: "BEL", countryName: "벨기에", aliases: ["벨기에", "BEL"] },
  { countryCode: "BRA", countryName: "브라질", aliases: ["브라질", "BRA"] },
  { countryCode: "CAN", countryName: "캐나다", aliases: ["캐나다", "CAN"] },
  {
    countryCode: "CHL",
    countryName: "칠레",
    aliases: ["칠레", "CHL", "Chile"],
  },
  { countryCode: "DNK", countryName: "덴마크", aliases: ["덴마크", "DNK"] },
  { countryCode: "FIN", countryName: "핀란드", aliases: ["핀란드", "FIN"] },
  { countryCode: "GRC", countryName: "그리스", aliases: ["그리스", "GRC"] },
  { countryCode: "HKG", countryName: "홍콩", aliases: ["홍콩", "HKG"] },
  {
    countryCode: "IDN",
    countryName: "인도네시아",
    aliases: ["인도네시아", "IDN"],
  },
  { countryCode: "ITA", countryName: "이탈리아", aliases: ["이탈리아", "ITA"] },
  {
    countryCode: "MYS",
    countryName: "말레이시아",
    aliases: ["말레이시아", "MYS"],
  },
  { countryCode: "MEX", countryName: "멕시코", aliases: ["멕시코", "MEX"] },
  { countryCode: "NZL", countryName: "뉴질랜드", aliases: ["뉴질랜드", "NZL"] },
  { countryCode: "NOR", countryName: "노르웨이", aliases: ["노르웨이", "NOR"] },
  { countryCode: "POL", countryName: "폴란드", aliases: ["폴란드", "POL"] },
  { countryCode: "PRT", countryName: "포르투갈", aliases: ["포르투갈", "PRT"] },
  { countryCode: "PHL", countryName: "필리핀", aliases: ["필리핀", "PHL"] },
  { countryCode: "SGP", countryName: "싱가포르", aliases: ["싱가포르", "SGP"] },
  {
    countryCode: "ZAF",
    countryName: "남아프리카공화국",
    aliases: ["남아공", "남아프리카공화국", "ZAF"],
  },
  { countryCode: "ESP", countryName: "스페인", aliases: ["스페인", "ESP"] },
  { countryCode: "SWE", countryName: "스웨덴", aliases: ["스웨덴", "SWE"] },
  { countryCode: "CHE", countryName: "스위스", aliases: ["스위스", "CHE"] },
  {
    countryCode: "TUR",
    countryName: "튀르키예",
    aliases: ["튀르키예", "터키", "TUR"],
  },
  { countryCode: "MMR", countryName: "미얀마", aliases: ["미얀마", "MMR"] },
  { countryCode: "VUT", countryName: "바누아투", aliases: ["바누아투", "VUT"] },
  { countryCode: "BHS", countryName: "바하마", aliases: ["바하마", "BHS"] },
];

function isIssuePerspectiveRequest(input: string) {
  return ISSUE_PERSPECTIVE_REQUEST_REGEX.test(input);
}

function isCountryNavigationRequest(input: string) {
  return /((로|으로)\s*(가\s*볼래|가볼래|가\s*보자|가보자|갈래|가자|가\s*줘|가줘|이동|옮겨|열어\s*줘|열어줘|보여\s*줘|보여줘|보러\s*가)|(가\s*볼래|가볼래|가\s*보자|가보자|갈래|가자|가\s*줘|가줘|이동|옮겨).*(로|으로))/i.test(
    input,
  );
}

function getIssueQaMode(input: string): IssueQaMode {
  if (isPersonalizedIssueQaRequest(input)) {
    return "personalized";
  }

  if (ISSUE_PERSPECTIVE_GUIDE_REQUEST_REGEX.test(input)) {
    return "perspective-guide";
  }

  if (ISSUE_VIDEO_REQUEST_REGEX.test(input)) {
    return "video";
  }

  if (isIssuePerspectiveRequest(input)) {
    return "perspective";
  }

  if (ISSUE_BACKGROUND_REQUEST_REGEX.test(input)) {
    return "background";
  }

  return "summary";
}

function resolveTargetPerspectiveCountry(input: string) {
  const compactInput = input.replace(/\s+/g, "").toLowerCase();
  let bestMatch: (typeof TARGET_PERSPECTIVE_COUNTRIES)[number] | null = null;
  let bestIndex = -1;
  let bestHasPerspectiveMarker = false;

  for (const country of TARGET_PERSPECTIVE_COUNTRIES) {
    for (const alias of country.aliases) {
      const normalizedAlias = alias.replace(/\s+/g, "").toLowerCase();
      const index = compactInput.indexOf(normalizedAlias);
      if (index < 0) {
        continue;
      }
      const afterAlias = compactInput.slice(index + normalizedAlias.length);
      const hasPerspectiveMarker = /^(에서는|에선|에서|은|는)/.test(afterAlias);
      if (
        !bestMatch ||
        (hasPerspectiveMarker && !bestHasPerspectiveMarker) ||
        (hasPerspectiveMarker === bestHasPerspectiveMarker && index > bestIndex)
      ) {
        bestMatch = country;
        bestIndex = index;
        bestHasPerspectiveMarker = hasPerspectiveMarker;
      }
    }
  }

  return bestMatch;
}

function isGenericIssueVideoLookupRequest(input: string) {
  return (
    /(영상|동영상|비디오|유튜브|youtube)/i.test(input) &&
    /(보여줘|보여 줘|열어줘|열어 줘|찾아줘|찾아 줘|목록|리스트)/.test(input) &&
    !/(틀어줘|틀어 줘|틀어|재생해줘|재생해 줘|재생|play|확대|크게|키워줘|키워 줘)/i.test(
      input,
    )
  );
}

function shouldTreatNumberedVideoRequestAsIssueVideo(
  input: string,
  options: DetectChatIntentOptions,
) {
  const activePanelType = options.context?.activePanel?.type ?? null;

  return (
    activePanelType !== "relatedVideo" &&
    (activePanelType === "countryIssues" ||
      activePanelType === "issueDetail" ||
      activePanelType === "subIssueDetail") &&
    Boolean(
      options.context?.selectedCountry?.countryId ?? options.activeCountryId,
    ) &&
    /(영상|동영상|비디오|유튜브|youtube)/i.test(input) &&
    getExplicitIssueReference(input).referenceType !== "none"
  );
}

export function detectChatIntent(
  input: string,
  options: DetectChatIntentOptions,
): ChatIntent {
  const hasCountryContext = Boolean(
    options.context?.selectedCountry?.countryId ?? options.activeCountryId,
  );
  const trimmedInput = stripLeadingVoiceInvocation(
    normalizeCountryNameVoiceTypos(
      normalizePersonalizedMorningTypo(input.trim()),
      hasCountryContext,
    ),
  );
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
  const contextualIssue = getSelectedIssueFromContext(
    options,
    contextualCountry,
  );

  const commandIntent = detectCommandIntent(trimmedInput);
  const shouldDeferCapabilityHelpToWeather =
    commandIntent?.type === "CAPABILITY_HELP" &&
    isWeatherIntent(trimmedInput) &&
    !isWeatherCapabilityHelpQuestion(trimmedInput);
  const shouldDeferRelatedVideoListToIssueQa =
    commandIntent?.type === "SHOW_RELATED_VIDEO_LIST" &&
    (getExplicitIssueReference(trimmedInput).referenceType !== "none" ||
      (Boolean(contextualIssue.issue) &&
        (isContextualIssueVideoRequest(trimmedInput) ||
          isGenericIssueVideoLookupRequest(trimmedInput))));
  const shouldDeferGenericVideoLookupToIssueQa =
    commandIntent?.type === "PLAY_RELATED_VIDEO" &&
    commandIntent.playbackMode !== "close-modal" &&
    commandIntent.videoNumber === null &&
    Boolean(contextualIssue.issue) &&
    isGenericIssueVideoLookupRequest(trimmedInput);
  const shouldDeferNumberedVideoLookupToIssueQa =
    commandIntent?.type === "PLAY_RELATED_VIDEO" &&
    commandIntent.playbackMode !== "close-modal" &&
    commandIntent.videoNumber !== null &&
    shouldTreatNumberedVideoRequestAsIssueVideo(trimmedInput, options);

  if (
    commandIntent &&
    !shouldDeferCapabilityHelpToWeather &&
    !shouldDeferRelatedVideoListToIssueQa &&
    !shouldDeferGenericVideoLookupToIssueQa &&
    !shouldDeferNumberedVideoLookupToIssueQa
  ) {
    return commandIntent;
  }

  if (isIssueCapabilityQuestion(trimmedInput)) {
    return {
      type: "GENERAL_QA",
      rawInput: trimmedInput,
    };
  }

  const stateCountry = getCountryFromContext(
    options.context?.selectedCountry?.countryId ?? options.activeCountryId,
    options.countryCatalogById,
  );
  const stateIssue = getSelectedIssueFromContext(options, stateCountry);
  const targetPerspectiveCountry =
    resolveTargetPerspectiveCountry(trimmedInput);

  if (
    !hasMultipleResolvedCountries &&
    resolvedCountry &&
    getExplicitIssueReference(trimmedInput).referenceType === "none" &&
    !isWeatherIntent(trimmedInput) &&
    isCountryNavigationRequest(trimmedInput)
  ) {
    return {
      type: "COUNTRY_ISSUE_LIST",
      rawInput: trimmedInput,
      country: resolvedCountry,
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: issueDateText,
    };
  }

  if (
    stateCountry &&
    stateIssue.issue &&
    isPersonalizedIssueQaRequest(trimmedInput)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: stateCountry,
      issue: stateIssue.issue,
      issueNumber: stateIssue.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: getSelectedSubIssueFromContext(options, stateIssue.issue),
    };
  }

  if (
    stateCountry &&
    stateIssue.issue &&
    ISSUE_PERSPECTIVE_GUIDE_REQUEST_REGEX.test(trimmedInput)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: stateCountry,
      issue: stateIssue.issue,
      issueNumber: stateIssue.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: getSelectedSubIssueFromContext(options, stateIssue.issue),
    };
  }

  if (
    targetPerspectiveCountry &&
    stateCountry &&
    stateIssue.issue &&
    isIssuePerspectiveRequest(trimmedInput)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: stateCountry,
      issue: stateIssue.issue,
      issueNumber: stateIssue.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: getSelectedSubIssueFromContext(options, stateIssue.issue),
      targetCountryCode: targetPerspectiveCountry.countryCode,
      targetCountryName: targetPerspectiveCountry.countryName,
    };
  }

  if (
    contextualCountry &&
    contextualIssue.issue &&
    ISSUE_CONTEXT_REFERENCE_REGEX.test(trimmedInput)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: getSelectedSubIssueFromContext(options, contextualIssue.issue),
    };
  }

  if (
    contextualCountry &&
    contextualIssue.issue &&
    isContextualIssueIdentityQuestion(trimmedInput)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: getSelectedSubIssueFromContext(options, contextualIssue.issue),
    };
  }

  if (
    !resolvedCountry &&
    contextualCountry &&
    contextualIssue.issue &&
    isIssueQaQuestion(trimmedInput, true, false, true)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: getSelectedSubIssueFromContext(options, contextualIssue.issue),
    };
  }

  if (
    !resolvedCountry &&
    contextualCountry &&
    !contextualIssue.issue &&
    isIssueQaQuestion(trimmedInput, true, false, true)
  ) {
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: null,
      issueNumber: null,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: "none",
      requestedIssueName: null,
      subIssue: null,
    };
  }

  if (!hasMultipleResolvedCountries && resolvedCountry) {
    const explicitReference = getExplicitIssueReference(trimmedInput);
    if (
      explicitReference.referenceType !== "none" &&
      ISSUE_PERSPECTIVE_GUIDE_REQUEST_REGEX.test(trimmedInput)
    ) {
      const matchedIssue = resolveIssueFromInput(
        trimmedInput,
        resolvedCountry.issues,
      );

      return {
        type: "ISSUE_QA",
        rawInput: trimmedInput,
        country: resolvedCountry,
        issue: matchedIssue.issue,
        issueNumber: explicitReference.issueNumber,
        qaMode: getIssueQaMode(trimmedInput),
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
        subIssue: getSelectedSubIssueFromContext(options, matchedIssue.issue),
      };
    }

    if (
      targetPerspectiveCountry &&
      explicitReference.referenceType !== "none" &&
      isIssuePerspectiveRequest(trimmedInput)
    ) {
      const matchedIssue = resolveIssueFromInput(
        trimmedInput,
        resolvedCountry.issues,
      );

      return {
        type: "ISSUE_QA",
        rawInput: trimmedInput,
        country: resolvedCountry,
        issue: matchedIssue.issue,
        issueNumber: explicitReference.issueNumber,
        qaMode: getIssueQaMode(trimmedInput),
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
        subIssue: getSelectedSubIssueFromContext(options, matchedIssue.issue),
        targetCountryCode: targetPerspectiveCountry.countryCode,
        targetCountryName: targetPerspectiveCountry.countryName,
      };
    }

    if (
      explicitReference.referenceType === "none" &&
      isIssueListIntent(trimmedInput) &&
      isBareCountryIssueListRequest(trimmedInput, resolvedCountry)
    ) {
      return {
        type: "COUNTRY_ISSUE_LIST",
        rawInput: trimmedInput,
        country: resolvedCountry,
        candidateCountries: [],
        unsupportedCountryNames: [],
        dateText: issueDateText,
      };
    }
  }

  const matchedCatalogIssue = resolveIssueByTitleAcrossCountries(
    trimmedInput,
    options.countryCatalog,
  );
  if (matchedCatalogIssue && hasSubIssueIntent(trimmedInput)) {
    const subIssueNumber = isSubIssueDetailReference(trimmedInput)
      ? parseOrdinalIndex(trimmedInput)
      : null;
    const subIssue =
      subIssueNumber !== null
        ? (matchedCatalogIssue.issue.subIssues[subIssueNumber - 1] ?? null)
        : null;

    if (subIssueNumber !== null) {
      return {
        type: "SUB_ISSUE_DETAIL",
        rawInput: trimmedInput,
        country: matchedCatalogIssue.country,
        issue: matchedCatalogIssue.issue,
        issueNumber: matchedCatalogIssue.issueNumber,
        subIssue,
        subIssueNumber,
        referenceType: "number",
      };
    }

    return {
      type: "SUB_ISSUE_LIST",
      rawInput: trimmedInput,
      country: matchedCatalogIssue.country,
      issue: matchedCatalogIssue.issue,
      issueNumber: matchedCatalogIssue.issueNumber,
    };
  }
  const shouldOpenMatchedCatalogIssue =
    matchedCatalogIssue &&
    getExplicitIssueReference(trimmedInput).referenceType === "none" &&
    !hasMultipleResolvedCountries &&
    (hasExplicitIssueIntent(trimmedInput) || isIssueListIntent(trimmedInput)) &&
    (!resolvedCountry ||
      resolvedCountry.countryId === matchedCatalogIssue.country.countryId);

  if (shouldOpenMatchedCatalogIssue) {
    return {
      type: "COUNTRY_ISSUE_DETAIL",
      rawInput: trimmedInput,
      country: matchedCatalogIssue.country,
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: issueDateText,
      issue: matchedCatalogIssue.issue,
      issueNumber: matchedCatalogIssue.issueNumber,
      referenceType: "title",
      requestedIssueName: matchedCatalogIssue.issue.title,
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

  if (
    hasMultipleResolvedCountries &&
    targetPerspectiveCountry &&
    isIssuePerspectiveRequest(trimmedInput)
  ) {
    const sourceCountry =
      resolvedCountries.find(
        (country) => country.countryId !== targetPerspectiveCountry.countryCode,
      ) ??
      resolvedCountries[0] ??
      null;
    const explicitReference = getExplicitIssueReference(trimmedInput);
    const matchedIssue = sourceCountry
      ? resolveIssueFromInput(trimmedInput, sourceCountry.issues)
      : null;

    if (sourceCountry && explicitReference.referenceType !== "none") {
      return {
        type: "ISSUE_QA",
        rawInput: trimmedInput,
        country: sourceCountry,
        issue: matchedIssue?.issue ?? null,
        issueNumber: explicitReference.issueNumber,
        qaMode: getIssueQaMode(trimmedInput),
        referenceType: explicitReference.referenceType,
        requestedIssueName: explicitReference.requestedIssueName,
        subIssue: getSelectedSubIssueFromContext(
          options,
          matchedIssue?.issue ?? null,
        ),
        targetCountryCode: targetPerspectiveCountry.countryCode,
        targetCountryName: targetPerspectiveCountry.countryName,
      };
    }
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

  const explicitIssueReferenceForQa = getExplicitIssueReference(trimmedInput);
  if (
    contextualCountry &&
    explicitIssueReferenceForQa.referenceType !== "none" &&
    isIssueQaQuestion(trimmedInput, false, true, true)
  ) {
    const matchedIssue = resolveIssueFromInput(
      trimmedInput,
      contextualCountry.issues,
    );

    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: matchedIssue.issue,
      issueNumber: explicitIssueReferenceForQa.issueNumber,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType: explicitIssueReferenceForQa.referenceType,
      requestedIssueName: explicitIssueReferenceForQa.requestedIssueName,
      subIssue: getSelectedSubIssueFromContext(options, matchedIssue.issue),
    };
  }

  if (isWeatherQaQuestion(trimmedInput)) {
    return {
      type: "WEATHER_QA",
      rawInput: trimmedInput,
      comparisonLocationName: extractWeatherQaComparisonLocation(
        trimmedInput,
        options.countryCatalog,
        resolveCountryFromInput,
      ),
    };
  }

  if (
    contextualCountry &&
    contextualIssue.issue &&
    hasSubIssueNavigationContext(options) &&
    isSubIssueBackIntent(trimmedInput)
  ) {
    return {
      type: "SUB_ISSUE_BACK",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
    };
  }

  if (
    contextualCountry &&
    shouldResolveBareOrdinalAsSubIssue(
      trimmedInput,
      options,
      contextualIssue.issue,
    )
  ) {
    const subIssueNumber = parseOrdinalIndex(trimmedInput);
    const subIssue =
      subIssueNumber !== null
        ? (contextualIssue.issue?.subIssues[subIssueNumber - 1] ?? null)
        : null;

    return {
      type: "SUB_ISSUE_DETAIL",
      rawInput: trimmedInput,
      country: contextualCountry,
      issue: contextualIssue.issue,
      issueNumber: contextualIssue.issueNumber,
      subIssue,
      subIssueNumber,
      referenceType: subIssueNumber !== null ? "number" : "none",
    };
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
    const issueNumber =
      matchedIssueForQa?.issueNumber ??
      (contextualIssue.issue && country
        ? country.issues.findIndex(
            (candidate) => candidate.id === contextualIssue.issue?.id,
          ) + 1
        : null) ??
      (matchedCatalogIssueForQa?.issue && matchedCatalogIssueForQa.country
        ? matchedCatalogIssueForQa.country.issues.findIndex(
            (candidate) => candidate.id === matchedCatalogIssueForQa.issue?.id,
          ) + 1
        : null);
    return {
      type: "ISSUE_QA",
      rawInput: trimmedInput,
      country,
      issue,
      issueNumber: issueNumber && issueNumber > 0 ? issueNumber : null,
      qaMode: getIssueQaMode(trimmedInput),
      referenceType:
        matchedIssueForQa?.referenceType ?? (issue ? "title" : "none"),
      requestedIssueName: matchedIssueForQa?.matchedTitle ?? null,
      subIssue: getSelectedSubIssueFromContext(options, issue),
    };
  }

  if (isScreenContextIntent(trimmedInput)) {
    return {
      type: "SCREEN_CONTEXT",
      rawInput: trimmedInput,
    };
  }

  if (
    contextualCountry &&
    explicitIssueReferenceForQa.referenceType !== "none" &&
    hasExplicitIssueIntent(trimmedInput)
  ) {
    const matchedIssue = resolveIssueFromInput(
      trimmedInput,
      contextualCountry.issues,
    );

    return {
      type: "COUNTRY_ISSUE_DETAIL",
      rawInput: trimmedInput,
      country: contextualCountry,
      candidateCountries: [],
      unsupportedCountryNames: [],
      dateText: issueDateText,
      issue: matchedIssue.issue,
      issueNumber:
        matchedIssue.issueNumber ?? explicitIssueReferenceForQa.issueNumber,
      referenceType:
        matchedIssue.referenceType !== "none"
          ? matchedIssue.referenceType
          : explicitIssueReferenceForQa.referenceType,
      requestedIssueName:
        matchedIssue.matchedTitle ??
        explicitIssueReferenceForQa.requestedIssueName,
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
      resolveCountryFromInput,
    );
    const weatherDateRequest = resolveWeatherDateRequest(trimmedInput);

    return {
      type: "WEATHER",
      rawInput: trimmedInput,
      dateKey: weatherDateRequest?.dateKey ?? null,
      dateLabel: weatherDateRequest?.label ?? null,
      locationName,
      needsLocation:
        locationName === null &&
        !(weatherDateRequest && options.previousWeatherLocationName),
    };
  }

  if (
    options.previousIntentType === "WEATHER" &&
    isWeatherLocationFollowUpRequest(trimmedInput) &&
    !isPersonalIssueIntent(trimmedInput) &&
    !hasExplicitIssueIntent(trimmedInput)
  ) {
    const locationName =
      extractWeatherLocation(
        trimmedInput,
        options.countryCatalog,
        resolveCountryFromInput,
      ) ?? extractWeatherLocationFromFollowUp(trimmedInput);

    if (locationName) {
      const weatherDateRequest = resolveWeatherDateRequest(trimmedInput);
      return {
        type: "WEATHER",
        rawInput: trimmedInput,
        dateKey: weatherDateRequest?.dateKey ?? null,
        dateLabel: weatherDateRequest?.label ?? null,
        locationName,
        needsLocation: false,
      };
    }
  }

  if (
    hasWeatherDateReference(trimmedInput) &&
    options.previousWeatherLocationName &&
    !isPersonalIssueIntent(trimmedInput) &&
    !hasExplicitIssueIntent(trimmedInput)
  ) {
    const weatherDateRequest = resolveWeatherDateRequest(trimmedInput);
    return {
      type: "WEATHER",
      rawInput: trimmedInput,
      dateKey: weatherDateRequest?.dateKey ?? null,
      dateLabel: weatherDateRequest?.label ?? null,
      locationName: null,
      needsLocation: false,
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
      const isBareListRequest =
        resolvedCountry &&
        explicitReference.referenceType === "none" &&
        isIssueListIntent(trimmedInput) &&
        isBareCountryIssueListRequest(trimmedInput, contextualCountry);

      if (
        !isBareListRequest &&
        (explicitReference.referenceType !== "none" ||
          matchedIssue.referenceType === "title")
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
