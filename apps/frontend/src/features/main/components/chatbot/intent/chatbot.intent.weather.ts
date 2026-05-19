import type { CountryCatalogItem } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import {
  FOLLOW_UP_TRAILING_LOCATION_PARTICLE_REGEX,
  HANGUL_JAMO_REGEX,
  LEADING_FOLLOW_UP_PREFIX_REGEX,
  QA_TRIGGER_REGEX,
  TRAILING_LOCATION_PARTICLE_REGEX,
  WEATHER_QA_SUBJECT_REGEX,
  WEATHER_REGEX,
} from "@/features/main/components/chatbot/intent/chatbot.intent.regex";
import { normalizeCompact } from "@/features/main/components/chatbot/intent/chatbot.text-normalizer";
import {
  resolveWeatherDateRequest,
  stripWeatherDateText,
  WEATHER_DATE_TEXT_REGEX,
} from "@/features/weather/date-utils";

type CountryResolver = (
  input: string,
  countryCatalog: CountryCatalogItem[],
) => CountryCatalogItem | null;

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
  "글피",
  "어제",
  "어저께",
  "다음주",
  "다음 주",
  "내주",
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

const OTHER_ASSISTANT_WAKE_REGEX =
  /^(하이|헤이|헬로|오케이|hey|hi|hello|ok)\s*(시리|구글|알렉사|siri|google|alexa)(?:\s|$|[?!.,~])/i;

function isOtherAssistantWakeInput(input: string) {
  return OTHER_ASSISTANT_WAKE_REGEX.test(input.trim());
}

export function isWeatherLocationFollowUpRequest(input: string) {
  const trimmedInput = input.trim();
  if (!trimmedInput || isOtherAssistantWakeInput(trimmedInput)) {
    return false;
  }

  if (LEADING_FOLLOW_UP_PREFIX_REGEX.test(trimmedInput)) {
    return true;
  }

  return /(은|는|이|가|도|쪽|지역|위치|곳)\s*[?!.,~]*$/.test(trimmedInput);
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
    .replace(WEATHER_DATE_TEXT_REGEX, " ")
    .replace(/\s+/g, " ")
    .replace(/^(?:은|는|이|가|을|를|에|에서|의)\s+/, "")
    .replace(TRAILING_LOCATION_PARTICLE_REGEX, "");

  if (OTHER_ASSISTANT_WAKE_REGEX.test(cleaned)) {
    return null;
  }

  if (!cleaned) {
    return null;
  }

  if (HANGUL_JAMO_REGEX.test(cleaned)) {
    return null;
  }

  if (normalizeCompact(cleaned).length < 2) {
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

export function isWeatherIntent(input: string) {
  return WEATHER_REGEX.test(input);
}

export function hasWeatherDateReference(input: string) {
  return resolveWeatherDateRequest(input) !== null;
}

export function isWeatherQaQuestion(input: string) {
  return QA_TRIGGER_REGEX.test(input) && WEATHER_QA_SUBJECT_REGEX.test(input);
}

export function extractWeatherLocation(
  input: string,
  countryCatalog: CountryCatalogItem[],
  resolveCountry: CountryResolver,
) {
  if (isOtherAssistantWakeInput(input)) {
    return null;
  }

  const locationInput = stripWeatherDateText(input);
  const resolvedCountry = resolveCountry(locationInput, countryCatalog);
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
    const match = locationInput.match(pattern);
    const cleaned = cleanLocationCandidate(match?.[1] ?? null);
    if (cleaned) {
      return cleaned;
    }
  }

  return null;
}

export function extractWeatherLocationFromFollowUp(input: string) {
  if (isOtherAssistantWakeInput(input)) {
    return null;
  }

  const quotedText = extractQuotedText(input);
  const cleanedQuotedText = cleanLocationCandidate(quotedText);
  if (cleanedQuotedText) {
    return cleanedQuotedText;
  }

  const normalizedInput = input
    .trim()
    .replace(WEATHER_DATE_TEXT_REGEX, " ")
    .replace(LEADING_FOLLOW_UP_PREFIX_REGEX, "")
    .replace(/[?!.,]+$/g, "")
    .replace(FOLLOW_UP_TRAILING_LOCATION_PARTICLE_REGEX, "")
    .trim();

  return cleanLocationCandidate(normalizedInput);
}

export function extractWeatherQaComparisonLocation(
  input: string,
  countryCatalog: CountryCatalogItem[],
  resolveCountry: CountryResolver,
) {
  if (isOtherAssistantWakeInput(input)) {
    return null;
  }

  const resolvedCountry = resolveCountry(input, countryCatalog);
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
      /(여기|여긴|여기도|여기요|현재\s*위치|지금\s*여기|이곳|이쪽|날씨|기온|온도|비|눈|강수|습도|바람|풍속|체감|기후|왜|왤캐|왤케|이유|원인|배경|영향|전망|설명|이렇게|이리|그렇게|그리|너무|많이|조금|좀|춥다|추워|추운|춥|차가워|차가운|쌀쌀|쌀쌀해|쌀쌀한|더워|더운|덥|덥다|습해|습한|건조해|건조한|비교|차이|보다|랑|하고|와|과|은|는|이|가|을|를|해줘|알려줘|설명해줘|보여줘|어때|어떻게)/g,
      " ",
    )
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleanLocationCandidate(normalizedInput);
}
