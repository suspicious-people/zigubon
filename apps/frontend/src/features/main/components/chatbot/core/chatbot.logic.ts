import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { InfoModalType } from "@/store/ui-store";
import type {
  ChatAction,
  ChatDinnerMenuEasterEgg,
  ChatExampleCard,
  ChatInputSource,
  ChatMessage,
} from "@/features/main/components/chatbot/core/chatbot.types";
import type { CountryCatalogItem } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type {
  IssueData,
  SubIssueData,
} from "@/features/main/components/globe.types";
import type { InfoModalPayload } from "@/store/ui-store";
import { formatKoreanOrdinalNumber } from "@/features/main/components/chatbot/intent/chatbot.ordinal";
import {
  buildGreetingSpeechText,
  buildPersonalizedIssueSpeechText,
  buildWeatherLookupSpeechText,
} from "@/features/main/components/chatbot/tts/chatbot.speech";

const CAPABILITY_EXAMPLE_CARDS: ChatExampleCard[] = [
  {
    title: "화면 조작",
    description: "지도, 시간, 화면 설명",
    examples: [
      {
        label: "화면 조작을 더 설명해줘",
        inputText: "화면 조작을 더 설명해줘",
      },
      { label: "지구본으로 보여줘", inputText: "지구본으로 보여줘" },
      { label: "2D 지도로 바꿔줘", inputText: "2D 지도로 바꿔줘" },
      { label: "현재 화면 설명해줘", inputText: "현재 화면 설명해줘" },
      { label: "영상 닫아줘", inputText: "영상 닫아줘" },
      { label: "챗봇 닫아줘", inputText: "챗봇 닫아줘" },
    ],
  },
  {
    title: "국가별 이슈",
    description: "나라별 이슈 열기",
    examples: [
      {
        label: "국가별 이슈를 어떻게 물어봐?",
        inputText: "국가별 이슈를 어떻게 물어봐?",
      },
      { label: "미국 이슈 알려줘", inputText: "미국 이슈 알려줘" },
      {
        label: "일본 2시간 전 이슈 알려줘",
        inputText: "일본 2시간 전 이슈 알려줘",
      },
      {
        label: "일본 두번째 이슈 보여줘",
        inputText: "일본 두번째 이슈 보여줘",
      },
      {
        label: "대한민국 이슈 요약해줘",
        inputText: "대한민국 이슈 요약해줘",
      },
      {
        label: "각국의 반응 보기",
        inputText: "각국의 반응 보기",
      },
    ],
  },
  {
    title: "맞춤 이슈",
    description: "개인 맞춤",
    examples: [
      {
        label: "맞춤 이슈는 어떻게 물어봐?",
        inputText: "맞춤 이슈는 어떻게 물어봐?",
      },
      {
        label: "나에게 중요한 이슈 보여줘",
        inputText: "나에게 중요한 이슈 보여줘",
      },
      { label: "맞춤 이슈 설명해줘", inputText: "맞춤 이슈 설명해줘" },
    ],
  },
  {
    title: "날씨",
    description: "도시별 날씨 보기",
    examples: [
      { label: "날씨는 어떻게 물어봐?", inputText: "날씨는 어떻게 물어봐?" },
      { label: "서울 날씨 어때?", inputText: "서울 날씨 어때?" },
      {
        label: "도쿄 내일 날씨 알려줘",
        inputText: "도쿄 내일 날씨 알려줘",
      },
      { label: "뉴욕 비 와?", inputText: "뉴욕 비 와?" },
    ],
  },
  {
    title: "음성 호출",
    description: "호출어, 음성답변",
    examples: [
      { label: "음성 호출은\n어떻게 써?", inputText: "음성 호출은 어떻게 써?" },
      { label: "하이 보니", inputText: "하이 보니" },
      { label: "바이 보니", inputText: "바이 보니" },
      { label: "음성모드 켜줘", inputText: "음성모드 켜줘" },
      { label: "음성답변 켜줘", inputText: "음성답변 켜줘" },
      { label: "마이크 권한 확인해줘", inputText: "마이크 권한 확인해줘" },
    ],
  },
];

const CAPABILITY_HELP_DETAILS: Record<
  string,
  {
    guideText: string;
    speechText: string;
  }
> = {
  "화면 조작": {
    guideText:
      "화면 조작은 지구본과 2D 지도 전환, 현재 화면 설명, 관련 영상이나 챗봇 창 닫기를 말로 실행하는 기능입니다.",
    speechText:
      "화면 조작은 지구본 보기, 2D 지도 전환, 현재 화면 설명, 영상 닫기 같은 명령으로 사용할 수 있어요.",
  },
  "국가별 이슈": {
    guideText:
      "국가별 이슈는 나라 이름을 함께 말하면 목록을 열고, 번호나 제목을 붙이면 상세 이슈를 열 수 있습니다. 이슈를 열면 요약, 배경, 관련 영상, 각국의 반응을 바로 이어서 선택할 수 있습니다.",
    speechText:
      "국가별 이슈는 나라 이름과 이슈 번호를 말해 열고, 요약이나 배경, 관련 영상, 각국의 반응을 이어서 볼 수 있어요.",
  },
  "맞춤 이슈": {
    guideText: "맞춤 이슈는 내 관심사와 가까운 이슈를 빠르게 여는 기능입니다.",
    speechText: "맞춤 이슈는 나에게 중요한 이슈 보여줘처럼 말하면 됩니다.",
  },
  날씨: {
    guideText:
      "날씨는 도시나 국가 이름에 오늘, 내일 같은 날짜 표현을 함께 붙여서 물어보면 됩니다.",
    speechText:
      "날씨는 서울 날씨 어때, 도쿄 내일 날씨 알려줘처럼 지역과 날짜를 함께 말하면 됩니다.",
  },
  "음성 호출": {
    guideText:
      "음성 호출은 대기 상태에서 '하이 보니' 또는 '하이 빅스비'로 듣기 모드를 켜고, 듣기 모드가 켜진 뒤 '바이 보니'로 호출 대기 상태에 돌아가는 방식입니다. 호출어는 버튼이나 텍스트 입력이 아니라 마이크가 켜진 상태에서 직접 말해야 합니다.",
    speechText:
      "음성 호출은 하이 보니나 하이 빅스비로 듣기 모드를 켜고, 듣기 모드에서 바이 보니로 호출 대기에 돌아갈 수 있어요.",
  },
};

function createInfoModalAction(
  label: string,
  infoModalType: InfoModalType,
  infoModalPayload?: InfoModalPayload,
): ChatAction {
  return {
    kind: "info-modal",
    label,
    infoModalType,
    infoModalPayload,
  };
}

export const INFO_MODAL_ACTIONS: ChatAction[] = [
  createInfoModalAction("맞춤 이슈 보기", "personalized_issues"),
  createInfoModalAction("날씨 확인", "weather"),
];

const BOT_STATUS_ACTIONS: ChatAction[] = [
  {
    kind: "follow-up-intent",
    label: "일본 이슈 보기",
    inputText: "일본 이슈 알려줘",
  },
  {
    kind: "follow-up-intent",
    label: "서울 날씨 보기",
    inputText: "서울 날씨 어때?",
  },
  {
    kind: "follow-up-intent",
    label: "사용법 보기",
    inputText: "뭐 할 수 있어?",
  },
];

const DINNER_MENUS = [
  "치킨",
  "피자",
  "탕수육",
  "햄버거",
  "부대찌개",
  "닭갈비",
  "샌드위치",
  "김밥",
  "떡볶이",
  "돈까스",
  "라멘",
  "라면",
  "파스타",
  "삼각김밥",
  "칼국수",
];

export const INFO_MODAL_LABELS: Record<InfoModalType, string> = {
  personalized_issues: "맞춤 이슈",
  weather: "날씨",
};

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "chatbot-welcome",
    role: "bot",
    text: "글로벌 이슈 도우미: 보니!\n지구를 보면서 궁금한 점은 무엇이든 물어보세요\n\n분류를 선택하면 바로 사용할 수 있는 명령어를 알려드릴게요.",
    exampleCards: CAPABILITY_EXAMPLE_CARDS,
  },
];

function getFocusedCapabilityTitle(input: string) {
  const normalizedInput = input.replace(/\s+/g, "").toLowerCase();
  return /(국가별|나라별|국가이슈|나라별이슈)/.test(normalizedInput)
    ? "국가별 이슈"
    : /(맞춤|개인|추천)/.test(normalizedInput)
      ? "맞춤 이슈"
      : /날씨|기온|온도/.test(normalizedInput)
        ? "날씨"
        : /음성|호출|호출어|하이보니|하이빅스비|바이보니|마이크/.test(
              normalizedInput,
            )
          ? "음성 호출"
          : /화면|조작|지도|지구본|글로브|2d|3d/.test(normalizedInput)
            ? "화면 조작"
            : null;
}

export function createMessage(
  role: ChatMessage["role"],
  text: string,
  actions?: ChatAction[],
  options?: {
    easterEgg?: ChatMessage["easterEgg"];
    exampleCards?: ChatExampleCard[];
    relatedVideos?: ChatMessage["relatedVideos"];
    source?: ChatInputSource;
    speechText?: string;
    status?: ChatMessage["status"];
  },
): ChatMessage {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    status: options?.status,
    speechText: options?.speechText,
    actions,
    easterEgg: options?.easterEgg,
    exampleCards: options?.exampleCards,
    relatedVideos: options?.relatedVideos,
    source: options?.source,
  };
}

function shuffleDinnerMenus() {
  const menus = [...DINNER_MENUS];

  for (let index = menus.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [menus[index], menus[randomIndex]] = [menus[randomIndex], menus[index]];
  }

  return menus;
}

function buildDinnerMenuReply(): Pick<
  ChatMessage,
  "text" | "actions" | "easterEgg" | "speechText"
> {
  const menus = shuffleDinnerMenus();
  const selectedMenu =
    menus[Math.floor(Math.random() * menus.length)] ?? menus[0];
  const easterEgg: ChatDinnerMenuEasterEgg = {
    type: "dinner-menu",
    menus,
    selectedMenu,
  };

  return {
    text: "보니 메뉴게임을 시작합니다. 결과는 게임판에서 확인해 주세요.",
    speechText: "저녁 메뉴를 뽑아볼게요.",
    easterEgg,
    actions: [
      createFollowUpIntentAction("다시 뽑기", "저녁메뉴 추천해줘"),
      createFollowUpIntentAction("날씨 보고 정하기", "서울 날씨 어때?"),
    ],
  };
}

export function formatIssueList(countryName: string, issues: IssueData[]) {
  return `${countryName}의 주요 이슈 ${issues.length}개를 화면에 열었습니다.\n\n자세히 보고 싶은 항목이 있으면 화면의 이슈 목록을 선택하거나 "두번째 이슈 보여줘"처럼 입력해 주세요.`;
}

export function buildSubIssueActions(
  country: CountryCatalogItem,
  issue: IssueData,
): ChatAction[] {
  return issue.subIssues.map((subIssue, index) => ({
    kind: "subissue-focus",
    label: formatKoreanOrdinalNumber(index + 1),
    countryId: country.countryId,
    countryName: country.countryName,
    issueId: issue.id,
    issueTitle: issue.title,
    subIssueId: subIssue.id,
    subIssueTitle: subIssue.title,
  }));
}

export function formatSubIssueList(issue: IssueData) {
  return `"${issue.title}"의 하위 이슈 ${issue.subIssues.length}개를 화면에 열었습니다.\n\n자세히 보고 싶은 항목이 있으면 화면의 하위 이슈 목록을 선택하거나 "첫 번째 서브이슈 열어줘"처럼 입력해 주세요.`;
}

export function buildSubIssueListReply(
  country: CountryCatalogItem,
  issue: IssueData,
) {
  return {
    text: formatSubIssueList(issue),
    speechText: `${issue.title}의 하위 이슈를 보여드릴게요.`,
    actions: buildSubIssueActions(country, issue),
  };
}

export function buildSubIssueOpenReply(
  country: CountryCatalogItem,
  issue: IssueData,
  subIssue: SubIssueData,
  subIssueNumber: number,
) {
  const subIssueOrdinalText = formatKoreanOrdinalNumber(subIssueNumber);

  return {
    text: `${country.countryName}의 "${issue.title}" 이슈에서 ${subIssueOrdinalText} 하위 이슈 "${subIssue.title}"를 열었습니다.\n\n${subIssue.detail}\n\n오른쪽 패널에서 상세 내용을 이어서 확인할 수 있어요.`,
    speechText: `${issue.title}의 ${subIssueOrdinalText} 하위 이슈 ${subIssue.title}를 열었습니다.`,
  };
}

function buildIssueFollowUpActions(
  country: CountryCatalogItem,
  issue: IssueData,
  issueNumber: number,
): ChatAction[] {
  const issuePrefix = `${country.countryName} ${formatKoreanOrdinalNumber(issueNumber)} 이슈`;
  const summaryInput = `${issuePrefix} 요약해줘`;
  const backgroundInput = `${issuePrefix} 배경 알려줘`;
  const relatedVideoInput = `${issuePrefix} 관련 영상 보여줘`;

  return [
    createFollowUpIntentAction(summaryInput, summaryInput),
    createFollowUpIntentAction(backgroundInput, backgroundInput),
    createFollowUpIntentAction(relatedVideoInput, relatedVideoInput),
    createFollowUpIntentAction("각국의 반응 보기", "각국의 반응 보기"),
  ];
}

export function buildIssueOpenReply(
  country: CountryCatalogItem,
  issue: IssueData,
  issueNumber: number,
) {
  const issueOrdinalText = formatKoreanOrdinalNumber(issueNumber);

  return {
    text: `${country.countryName}의 ${issueOrdinalText} 이슈는 "${issue.title}"입니다.`,
    speechText: `${country.countryName}의 ${issueOrdinalText} 이슈는 ${issue.title}입니다. 요약이나 배경, 관련 영상을 이어서 물어봐 주세요.`,
    actions: buildIssueFollowUpActions(country, issue, issueNumber),
  };
}

export function buildIssueNotFoundReply(country: CountryCatalogItem) {
  return {
    text: `말씀하신 이슈를 ${country.countryName} 목록에서 정확히 찾지 못했습니다.\n\n화면에 현재 확인 가능한 이슈 목록을 열어둘게요.`,
    speechText: `${country.countryName} 목록에서 말씀하신 이슈를 정확히 찾지 못했습니다. 화면의 이슈 목록에서 다시 선택해 주세요.`,
  };
}

export function buildIssueNumberOutOfRangeReply(
  country: CountryCatalogItem,
  requestedIssueNumber: number,
) {
  const issueCount = country.issues.length;
  const issueCountText = formatKoreanOrdinalNumber(issueCount);
  const requestedIssueText = formatKoreanOrdinalNumber(requestedIssueNumber);

  return {
    text: `${country.countryName} 이슈는 현재 ${issueCountText}까지 확인할 수 있어요. ${requestedIssueText} 이슈는 현재 표시된 목록에 없습니다.\n\n화면의 이슈 목록에서 가능한 항목을 선택해 주세요.`,
    speechText: `${country.countryName} 이슈는 현재 ${issueCountText}까지 확인할 수 있습니다. ${requestedIssueText} 이슈는 현재 목록에 없습니다.`,
  };
}

export function buildSubIssueNumberOutOfRangeReply(
  issue: IssueData,
  requestedSubIssueNumber: number,
) {
  const subIssueCount = issue.subIssues.length;
  const subIssueCountText = formatKoreanOrdinalNumber(subIssueCount);
  const requestedSubIssueText = formatKoreanOrdinalNumber(
    requestedSubIssueNumber,
  );

  return {
    text: `"${issue.title}"의 하위 이슈는 현재 ${subIssueCountText}까지 확인할 수 있어요. ${requestedSubIssueText} 하위 이슈는 현재 표시된 목록에 없습니다.\n\n화면의 하위 이슈 목록에서 가능한 항목을 선택해 주세요.`,
    speechText: `${issue.title}의 하위 이슈는 현재 ${subIssueCountText}까지 확인할 수 있습니다. ${requestedSubIssueText} 하위 이슈는 현재 목록에 없습니다.`,
  };
}

export function buildCountrySelectionReply() {
  return {
    text: '어느 나라를 기준으로 볼지 먼저 알려주면 바로 연결할 수 있어요. 예를 들어 "미국 이슈 알려줘", "일본 두번째 이슈 보여줘", "아랍 에너지 이슈 설명해줘"처럼 말해 주세요.',
  };
}

export function buildCountryAmbiguityReply(
  countries: CountryCatalogItem[],
  dateText: string | null,
  issueNumber?: number | null,
) {
  const candidateCountries = countries.slice(0, 4);
  const countryNames = candidateCountries
    .map((country) => country.countryName)
    .join(", ");
  const datePrefix = dateText ? `${dateText} ` : "";
  const issueReferenceText = issueNumber
    ? ` ${formatKoreanOrdinalNumber(issueNumber)} 이슈`
    : " 이슈";

  return {
    text: `${countryNames} 국가가 함께 언급됐어요. 현재는 한 번에 한 나라의 이슈 화면만 열 수 있어서, 먼저 볼 나라를 선택해 주세요.`,
    speechText:
      "여러 나라가 함께 언급되었습니다. 먼저 볼 나라를 선택해 주세요.",
    actions: candidateCountries.map((country) =>
      createFollowUpIntentAction(
        `${country.countryName} 보기`,
        `${datePrefix}${country.countryName}${issueReferenceText} 알려줘`,
      ),
    ),
  };
}

export function buildUnsupportedCountryReply(
  unsupportedCountryNames: string[],
  candidateCountries: CountryCatalogItem[],
  supportedCountries: CountryCatalogItem[],
  dateText: string | null,
) {
  const unsupportedText = unsupportedCountryNames
    .map((countryName) => `"${countryName}"`)
    .join(", ");
  const availableCandidates =
    candidateCountries.length > 0 ? candidateCountries : supportedCountries;
  const availableCountryNames = availableCandidates
    .map((country) => country.countryName)
    .join(", ");
  const datePrefix = dateText ? `${dateText} ` : "";
  const guideText =
    candidateCountries.length > 0
      ? `요청에서 확인 가능한 국가는 ${availableCountryNames}입니다. 먼저 볼 나라를 선택해 주세요.`
      : `현재 이슈를 확인할 수 있는 국가는 ${availableCountryNames}입니다. 지원 중인 나라 이름으로 다시 물어봐 주세요.`;

  return {
    text: `${unsupportedText}는 현재 지원하는 국가 목록에 없습니다.\n\n${guideText}`,
    speechText: `${unsupportedText}는 현재 지원하는 국가 목록에 없습니다.`,
    actions: availableCandidates.map((country) =>
      createFollowUpIntentAction(
        `${country.countryName} 보기`,
        `${datePrefix}${country.countryName} 이슈 알려줘`,
      ),
    ),
  };
}

function createFollowUpIntentAction(
  label: string,
  inputText: string,
): ChatAction {
  return {
    kind: "follow-up-intent",
    label,
    inputText,
  };
}

function isVoiceOnlyWakeExample(example: ChatExampleCard["examples"][number]) {
  return /^(하이\s*보니|바이\s*보니)$/i.test(example.inputText.trim());
}

function buildCapabilityCommandHelpReply(
  input: string,
): Pick<ChatMessage, "text" | "actions" | "speechText"> | null {
  const focusedTitle = getFocusedCapabilityTitle(input);
  if (!focusedTitle) return null;

  const card = CAPABILITY_EXAMPLE_CARDS.find(
    (candidate) => candidate.title === focusedTitle,
  );
  const guide = CAPABILITY_HELP_DETAILS[focusedTitle];
  if (!card || !guide) return null;

  const commandExamples = card.examples.slice(1);
  const voiceOnlyExamples = commandExamples.filter(isVoiceOnlyWakeExample);
  const clickableExamples = commandExamples.filter(
    (example) => !isVoiceOnlyWakeExample(example),
  );
  const voiceOnlyText = voiceOnlyExamples
    .map((example) => `- "${example.inputText}"`)
    .join("\n");
  const clickableText = clickableExamples
    .map((example) => `- "${example.inputText}"`)
    .join("\n");
  const exampleText =
    voiceOnlyExamples.length > 0
      ? `음성으로 말하기:\n${voiceOnlyText}\n\n채팅에서 실행 가능한 명령:\n${clickableText}`
      : clickableText;

  return {
    text: `${focusedTitle} 명령어는 이렇게 말하면 됩니다.\n\n${guide.guideText}\n\n${exampleText}`,
    speechText: guide.speechText,
    actions: clickableExamples.map((example) =>
      createFollowUpIntentAction(example.label, example.inputText),
    ),
  };
}

function isWakeGreetingInput(input: string) {
  return /^하이\s*(보니|빅스비)[\s.!?~]*$/i.test(input.trim());
}

function buildGreetingCapabilityReply(): Pick<
  ChatMessage,
  "text" | "actions" | "exampleCards" | "speechText"
> {
  return {
    text: "안녕하세요. 저는 보니예요.\n\n국가별 이슈, 맞춤 이슈, 날씨, 화면 조작, 음성 호출을 도와드릴 수 있어요. 아래 분류를 누르면 바로 쓸 수 있는 예시 문장을 보여드릴게요.",
    speechText: buildGreetingSpeechText(),
    actions: INFO_MODAL_ACTIONS,
    exampleCards: CAPABILITY_EXAMPLE_CARDS,
  };
}

export function summarizeIntent(intent: ChatIntent) {
  if (intent.type === "CAPABILITY_HELP") {
    return "도움말";
  }

  if (intent.type === "BOT_IDENTITY") {
    return "자기소개";
  }

  if (intent.type === "BOT_STATUS") {
    return "상태 확인";
  }

  if (intent.type === "GREETING") {
    return "인사";
  }

  if (intent.type === "THANKS") {
    return "감사 인사";
  }

  if (intent.type === "CLOSE_MODAL") {
    return "창 닫기";
  }

  if (intent.type === "CLOSE_CHATBOT_PANEL") {
    return "챗봇 닫기";
  }

  if (intent.type === "MINIMIZE_CHATBOT_PANEL") {
    return "챗봇 최소화";
  }

  if (intent.type === "LOGOUT") {
    return "로그아웃";
  }

  if (intent.type === "ENABLE_VOICE_MODE") {
    return "음성모드 켜기";
  }

  if (intent.type === "DISABLE_VOICE_MODE") {
    return "음성모드 끄기";
  }

  if (intent.type === "ENABLE_SPEECH_ANSWER") {
    return "음성답변 켜기";
  }

  if (intent.type === "DISABLE_SPEECH_ANSWER") {
    return "음성답변 끄기";
  }

  if (intent.type === "REQUEST_MICROPHONE_PERMISSION") {
    return "마이크 권한 확인";
  }

  if (intent.type === "REQUEST_NOTIFICATION_PERMISSION") {
    return "알림 권한 확인";
  }

  if (intent.type === "READ_TEXT_ALOUD") {
    return "문장 읽기";
  }

  if (intent.type === "CLEAR_CHAT_MESSAGES") {
    return "채팅 기록 삭제";
  }

  if (intent.type === "DINNER_MENU") {
    return "저녁 메뉴 추천";
  }

  if (intent.type === "PLAY_RELATED_VIDEO") {
    const actionText =
      intent.playbackMode === "close-modal" ? "확대 닫기" : "확대 재생";
    return intent.videoNumber
      ? `${intent.videoNumber}번 영상 ${actionText}`
      : `추천 영상 ${actionText}`;
  }

  if (intent.type === "SHOW_RELATED_VIDEO_LIST") {
    return "관련 영상 더보기";
  }

  if (intent.type === "MAP_VIEW") {
    return "지도 보기";
  }

  if (intent.type === "GLOBE_VIEW") {
    return "지구본 보기";
  }

  if (intent.type === "RESET_GLOBE_VIEW") {
    return "지구본 초기화";
  }

  if (intent.type === "CURRENT_TIME_VIEW") {
    return "현재 시간";
  }

  if (intent.type === "SCREEN_CONTEXT") {
    return "현재 화면 설명";
  }

  if (intent.type === "PERSONAL_ISSUE") {
    return "개인 맞춤 이슈";
  }

  if (intent.type === "WEATHER") {
    const dateLabel = intent.dateLabel ? `${intent.dateLabel} ` : "";
    return intent.locationName
      ? `${dateLabel}${intent.locationName} 날씨`
      : `${dateLabel}날씨`.trim();
  }

  if (intent.type === "ISSUE_QA") {
    return intent.issue ? `${intent.issue.title} 설명` : "이슈 설명";
  }

  if (intent.type === "WEATHER_QA") {
    return "날씨 설명";
  }

  if (intent.type === "GENERAL_QA") {
    return "일반 설명";
  }

  if (intent.type === "COUNTRY_ISSUE_LIST") {
    return intent.country ? `${intent.country.countryName} 이슈` : "국가 이슈";
  }

  if (intent.type === "COUNTRY_ISSUE_DETAIL") {
    if (intent.country && intent.issueNumber) {
      return `${intent.country.countryName} ${formatKoreanOrdinalNumber(intent.issueNumber)} 이슈`;
    }

    if (intent.country && intent.requestedIssueName) {
      return `${intent.country.countryName} ${intent.requestedIssueName}`;
    }

    if (intent.country) {
      return `${intent.country.countryName} 이슈`;
    }

    if (intent.requestedIssueName) {
      return `${intent.requestedIssueName} 이슈`;
    }

    return "이슈 상세";
  }

  if (intent.type === "SUB_ISSUE_LIST") {
    return intent.issue ? `${intent.issue.title} 하위 이슈` : "하위 이슈";
  }

  if (intent.type === "SUB_ISSUE_DETAIL") {
    return intent.subIssue ? `${intent.subIssue.title} 하위 이슈` : "하위 이슈";
  }

  if (intent.type === "SUB_ISSUE_BACK") {
    return intent.issue ? `${intent.issue.title} 이슈로 돌아가기` : "뒤로가기";
  }

  return "요청";
}

export function buildMultiIntentReply(params: {
  currentIntent: ChatIntent;
  pendingIntent: ChatIntent;
  pendingInputText: string;
  currentReply: Pick<ChatMessage, "text" | "actions" | "speechText">;
  currentHandled: boolean;
}): Pick<ChatMessage, "text" | "actions" | "speechText"> {
  const currentSummary = summarizeIntent(params.currentIntent);
  const pendingSummary = summarizeIntent(params.pendingIntent);
  const introText = params.currentHandled
    ? `요청을 두 가지로 이해했어요.\n먼저 '${currentSummary}'를 보여드릴게요. '${pendingSummary}'는 아래 버튼으로 이어서 확인할 수 있어요.`
    : `요청을 두 가지로 이해했어요.\n먼저 '${currentSummary}'를 확인하고 있습니다. 추가 정보가 필요하면 '${pendingSummary}'를 먼저 볼 수도 있어요.`;
  const followUpLabel = params.currentHandled
    ? `${pendingSummary} 보기`
    : `${pendingSummary} 먼저 보기`;

  return {
    text: `${introText}\n\n${params.currentReply.text}`,
    speechText:
      `${currentSummary}를 먼저 보여드릴게요. ${params.currentReply.speechText ?? ""}`.trim(),
    actions: [
      ...(params.currentReply.actions ?? []),
      createFollowUpIntentAction(followUpLabel, params.pendingInputText),
    ],
  };
}

export function buildModalReply(
  intent: ChatIntent,
): Pick<
  ChatMessage,
  "text" | "actions" | "easterEgg" | "exampleCards" | "speechText"
> {
  if (intent.type === "CAPABILITY_HELP") {
    if (isWakeGreetingInput(intent.rawInput)) {
      return buildGreetingCapabilityReply();
    }

    const commandHelpReply = buildCapabilityCommandHelpReply(intent.rawInput);
    if (commandHelpReply) {
      return commandHelpReply;
    }

    return {
      text: "현재 사용할 수 있는 명령어 목록이에요.\n\n분류를 선택하면 바로 실행 가능한 문장들을 볼 수 있어요.",
      speechText:
        "화면 조작, 국가별 이슈, 맞춤 이슈, 날씨, 음성 호출을 도와드릴 수 있어요.",
      exampleCards: CAPABILITY_EXAMPLE_CARDS,
    };
  }

  if (intent.type === "BOT_IDENTITY") {
    return {
      text: "저는 보니에요. 지구본과 지도 위에서 국가별 이슈, 맞춤 이슈, 날씨를 빠르게 찾아드리는 AI 도우미입니다.\n\n편하게 보니라고 불러주세요.",
      speechText:
        "저는 보니에요. 국가별 이슈와 날씨를 도와드리는 AI 도우미입니다.",
      actions: INFO_MODAL_ACTIONS,
    };
  }

  if (intent.type === "BOT_STATUS") {
    return {
      text: "사용자님의 질문을 기다리고 있어요.\n\n국가별 이슈, 맞춤 이슈, 날씨, 화면 조작을 도와드릴 수 있어요. 궁금한 나라나 도시를 말해 주면 바로 찾아볼게요.",
      speechText:
        "사용자님의 질문을 기다리고 있어요. 국가별 이슈, 맞춤 이슈, 날씨, 화면 조작을 도와드릴 수 있습니다.",
      actions: BOT_STATUS_ACTIONS,
    };
  }

  if (intent.type === "GREETING") {
    return buildGreetingCapabilityReply();
  }

  if (intent.type === "THANKS") {
    return {
      text: "천만에요. 필요하면 언제든 국가별 이슈나 날씨를 이어서 물어봐 주세요.",
      speechText:
        "천만에요. 필요하면 언제든 국가별 이슈나 날씨를 이어서 물어봐 주세요.",
    };
  }

  if (intent.type === "CLOSE_MODAL") {
    return {
      text: "열려 있던 창을 닫았습니다.",
      speechText: "열려 있던 창을 닫았습니다.",
    };
  }

  if (intent.type === "CLOSE_CHATBOT_PANEL") {
    return {
      text: "도우미 창을 닫았습니다.",
      speechText: "도우미 창을 닫았습니다.",
    };
  }

  if (intent.type === "MINIMIZE_CHATBOT_PANEL") {
    return {
      text: "도우미 창을 아이콘으로 접었습니다.",
      speechText: "도우미 창을 아이콘으로 접었습니다.",
    };
  }

  if (intent.type === "LOGOUT") {
    return {
      text: "로그아웃 요청을 확인했습니다.",
      speechText: "로그아웃 요청을 확인했습니다.",
    };
  }

  if (intent.type === "ENABLE_VOICE_MODE") {
    return {
      text: "음성모드 켜기 요청을 확인했습니다.",
      speechText: "음성모드 켜기 요청을 확인했습니다.",
    };
  }

  if (intent.type === "DISABLE_VOICE_MODE") {
    return {
      text: "음성모드 끄기 요청을 확인했습니다.",
      speechText: "음성모드 끄기 요청을 확인했습니다.",
    };
  }

  if (intent.type === "ENABLE_SPEECH_ANSWER") {
    return {
      text: "음성답변 켜기 요청을 확인했습니다.",
      speechText: "음성답변 켜기 요청을 확인했습니다.",
    };
  }

  if (intent.type === "DISABLE_SPEECH_ANSWER") {
    return {
      text: "음성답변 끄기 요청을 확인했습니다.",
      speechText: "음성답변 끄기 요청을 확인했습니다.",
    };
  }

  if (intent.type === "REQUEST_MICROPHONE_PERMISSION") {
    return {
      text: "마이크 권한 상태를 확인했습니다.",
      speechText: "마이크 권한 상태를 확인했습니다.",
    };
  }

  if (intent.type === "REQUEST_NOTIFICATION_PERMISSION") {
    return {
      text: "알림 권한 상태를 확인했습니다.",
      speechText: "알림 권한 상태를 확인했습니다.",
    };
  }

  if (intent.type === "READ_TEXT_ALOUD") {
    return {
      text: `요청한 문장을 읽었습니다.\n\n"${intent.textToRead}"`,
      speechText: intent.textToRead,
    };
  }

  if (intent.type === "CLEAR_CHAT_MESSAGES") {
    return {
      text: "채팅 기록 삭제 요청을 확인했습니다.",
      speechText: "채팅 기록 삭제 요청을 확인했습니다.",
    };
  }

  if (intent.type === "DINNER_MENU") {
    return buildDinnerMenuReply();
  }

  if (intent.type === "MAP_VIEW") {
    return {
      text: "Google 지도 화면으로 전환했습니다.",
      speechText: "Google 지도 화면으로 전환했습니다.",
    };
  }

  if (intent.type === "GLOBE_VIEW") {
    return {
      text: "3D 지구본 화면으로 전환했습니다.",
      speechText: "3D 지구본 화면으로 전환했습니다.",
    };
  }

  if (intent.type === "RESET_GLOBE_VIEW") {
    return {
      text: "지구본 화면을 초기 위치로 되돌렸습니다.",
      speechText: "지구본 화면을 초기 위치로 되돌렸습니다.",
    };
  }

  if (intent.type === "CURRENT_TIME_VIEW") {
    return {
      text: "시간 선택을 현재 시간으로 맞췄습니다.",
      speechText: "시간 선택을 현재 시간으로 맞췄습니다.",
    };
  }

  if (intent.type === "SCREEN_CONTEXT") {
    return {
      text: "현재 보고 있는 화면을 설명해드릴게요.",
      speechText: "현재 보고 있는 화면을 설명해드릴게요.",
    };
  }

  if (intent.type === "WEATHER") {
    if (intent.needsLocation) {
      return {
        text: '어느 지역의 날씨가 궁금한지 알려주세요.\n\n예를 들어 "서울 날씨 어때?", "도쿄 내일 날씨 알려줘"처럼 입력하면 바로 확인해드릴게요.',
        speechText:
          "어느 지역의 날씨가 궁금한지 알려주시면 바로 확인해드릴게요.",
      };
    }

    return {
      text: `${intent.locationName}의 ${intent.dateLabel ?? "오늘"} 날씨를 확인했습니다.`,
      speechText: buildWeatherLookupSpeechText({
        name: intent.locationName,
        country: null,
        latitude: 0,
        longitude: 0,
        timezone: null,
      }),
    };
  }

  if (intent.type === "PERSONAL_ISSUE") {
    return {
      text: "관심사와 관련도가 높은 맞춤 이슈를 준비했습니다.",
      speechText: buildPersonalizedIssueSpeechText(),
      actions: [
        createInfoModalAction("맞춤 이슈 다시 보기", "personalized_issues"),
      ],
    };
  }

  return {
    text: "요청을 정확히 이해하지 못했어요.\n\n대신 지금 사용할 수 있는 명령어 목록을 보여드릴게요. 분류를 선택하면 바로 실행 가능한 문장들을 볼 수 있어요.",
    speechText: "현재는 맞춤 이슈, 국가별 이슈, 날씨 요청을 안내할 수 있어요.",
    exampleCards: CAPABILITY_EXAMPLE_CARDS,
  };
}
