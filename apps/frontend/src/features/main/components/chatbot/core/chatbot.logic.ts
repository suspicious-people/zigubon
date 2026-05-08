import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { InfoModalType } from "@/store/ui-store";
import type {
  ChatAction,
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
import {
  buildGreetingSpeechText,
  buildIssueOpenSpeechText,
  buildPersonalizedIssueSpeechText,
  buildWeatherLookupSpeechText,
  buildWorldTopIssueSpeechText,
} from "@/features/main/components/chatbot/tts/chatbot.speech";

const SUPPORTED_REQUEST_EXAMPLES = [
  '"미국 이슈 알려줘"',
  '"오늘 주요 이슈 보여줘"',
  '"서울 날씨 어때?"',
];

const CAPABILITY_EXAMPLE_CARDS: ChatExampleCard[] = [
  {
    title: "국가별 이슈",
    description: "지원 국가의 현재 이슈를 열고, 번호나 제목으로 깊게 볼 수 있어요.",
    examples: [
      { label: "대한민국 이슈", inputText: "대한민국 이슈 알려줘" },
      { label: "미국 2번 이슈", inputText: "미국 2번 이슈 보여줘" },
      { label: "일본 이슈 설명", inputText: "일본 이슈 설명해줘" },
    ],
  },
  {
    title: "맞춤/글로벌 이슈",
    description: "나와 관련된 이슈나 전 세계 주요 이슈를 모달로 볼 수 있어요.",
    examples: [
      { label: "맞춤 이슈", inputText: "나와 관련된 이슈 보여줘" },
      { label: "전국적인 이슈", inputText: "전국적인 이슈 알려줘" },
      { label: "오늘 주요 이슈", inputText: "오늘 주요 이슈 보여줘" },
    ],
  },
  {
    title: "날씨",
    description: "도시나 국가 이름으로 날씨를 검색하고 지도 위치까지 이어서 볼 수 있어요.",
    examples: [
      { label: "서울 날씨", inputText: "서울 날씨 어때?" },
      { label: "도쿄 내일 날씨", inputText: "도쿄 내일 날씨 알려줘" },
      { label: "뉴욕 기온", inputText: "뉴욕 기온 알려줘" },
    ],
  },
  {
    title: "화면 조작",
    description: "지구본, 지도, 현재 시간, 창 닫기 같은 화면 명령도 처리해요.",
    examples: [
      { label: "지구본으로", inputText: "지구본으로" },
      { label: "2D 지도로", inputText: "2d로" },
      { label: "상단 시간 현재로", inputText: "현재 시간으로 맞춰줘" },
    ],
  },
];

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
  createInfoModalAction("주요 이슈 보기", "world_top_issues"),
  createInfoModalAction("맞춤 이슈 보기", "personalized_issues"),
  createInfoModalAction("날씨 확인", "weather"),
];

export const INFO_MODAL_LABELS: Record<InfoModalType, string> = {
  world_top_issues: "주요 이슈",
  personalized_issues: "맞춤 이슈",
  weather: "날씨",
};

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "chatbot-welcome",
    role: "bot",
    text: '안녕하세요. 필요한 정보를 빠르게 찾아드릴게요.\n\n국가별 이슈, 오늘의 주요 이슈, 맞춤 이슈, 날씨를 물어볼 수 있어요. 예를 들어 "미국 이슈 알려줘", "서울 날씨 어때?", "나에게 중요한 이슈 보여줘"처럼 입력해 보세요.',
    actions: INFO_MODAL_ACTIONS,
  },
];

export function createMessage(
  role: ChatMessage["role"],
  text: string,
  actions?: ChatAction[],
  options?: {
    exampleCards?: ChatExampleCard[];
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
    exampleCards: options?.exampleCards,
    source: options?.source,
  };
}

export function formatIssueList(countryName: string, issues: IssueData[]) {
  return `${countryName}의 주요 이슈 ${issues.length}개를 화면에 열었습니다.\n\n자세히 보고 싶은 항목이 있으면 화면의 이슈 목록을 선택하거나 "2번 이슈 보여줘"처럼 입력해 주세요.`;
}

export function buildSubIssueActions(
  country: CountryCatalogItem,
  issue: IssueData,
): ChatAction[] {
  return issue.subIssues.map((subIssue, index) => ({
    kind: "subissue-focus",
    label: `${index + 1}번`,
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
  return {
    text: `${country.countryName}의 "${issue.title}" 이슈에서 ${subIssueNumber}번 하위 이슈 "${subIssue.title}"를 열었습니다.\n\n${subIssue.detail}\n\n오른쪽 패널에서 상세 내용을 이어서 확인할 수 있어요.`,
    speechText: `${issue.title}의 ${subIssueNumber}번 하위 이슈 ${subIssue.title}를 열었습니다.`,
  };
}

export function buildIssueOpenReply(
  country: CountryCatalogItem,
  issue: IssueData,
  issueNumber: number,
) {
  return {
    text: `${country.countryName}의 ${issueNumber}번 이슈 "${issue.title}"를 열었습니다.\n\n${issue.summary}\n\n오른쪽 패널에서 배경과 관련 내용을 이어서 확인할 수 있어요.`,
    speechText: buildIssueOpenSpeechText(
      country.countryName,
      issue,
      issueNumber,
    ),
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
  return {
    text: `${country.countryName} 이슈는 현재 ${issueCount}번까지 확인할 수 있어요. ${requestedIssueNumber}번 이슈는 현재 표시된 목록에 없습니다.\n\n화면의 이슈 목록에서 가능한 항목을 선택해 주세요.`,
    speechText: `${country.countryName} 이슈는 현재 ${issueCount}번까지 확인할 수 있습니다. ${requestedIssueNumber}번 이슈는 현재 목록에 없습니다.`,
  };
}

export function buildSubIssueNumberOutOfRangeReply(
  issue: IssueData,
  requestedSubIssueNumber: number,
) {
  const subIssueCount = issue.subIssues.length;
  return {
    text: `"${issue.title}"의 하위 이슈는 현재 ${subIssueCount}번까지 확인할 수 있어요. ${requestedSubIssueNumber}번 하위 이슈는 현재 표시된 목록에 없습니다.\n\n화면의 하위 이슈 목록에서 가능한 항목을 선택해 주세요.`,
    speechText: `${issue.title}의 하위 이슈는 현재 ${subIssueCount}번까지 확인할 수 있습니다. ${requestedSubIssueNumber}번 하위 이슈는 현재 목록에 없습니다.`,
  };
}

export function buildCountrySelectionReply() {
  return {
    text: '어느 나라를 기준으로 볼지 먼저 알려주면 바로 연결할 수 있어요. 예를 들어 "미국 이슈 알려줘", "일본 2번 이슈 보여줘", "아랍 에너지 이슈 설명해줘"처럼 말해 주세요.',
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
  const issueReferenceText = issueNumber ? ` ${issueNumber}번 이슈` : " 이슈";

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

function formatSupportedRequestExamples() {
  return SUPPORTED_REQUEST_EXAMPLES.map((example) => `- ${example}`).join("\n");
}

export function summarizeIntent(intent: ChatIntent) {
  if (intent.type === "CAPABILITY_HELP") {
    return "도움말";
  }

  if (intent.type === "BOT_IDENTITY") {
    return "자기소개";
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

  if (intent.type === "WORLD_TOP_ISSUE") {
    return "주요 이슈";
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
      return `${intent.country.countryName} ${intent.issueNumber}번 이슈`;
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
): Pick<ChatMessage, "text" | "actions" | "exampleCards" | "speechText"> {
  if (intent.type === "CAPABILITY_HELP") {
    return {
      text: "궁금한 내용을 선택하거나, 아래 예시처럼 바로 질문해 주세요.",
      speechText:
        "국가별 이슈, 맞춤 이슈, 주요 글로벌 이슈, 날씨, 화면 조작을 도와드릴 수 있어요.",
      exampleCards: CAPABILITY_EXAMPLE_CARDS,
      actions: INFO_MODAL_ACTIONS,
    };
  }

  if (intent.type === "BOT_IDENTITY") {
    return {
      text: "저는 보니에요. 지구본과 지도 위에서 국가별 이슈, 맞춤 이슈, 주요 글로벌 이슈, 날씨를 빠르게 찾아드리는 AI 도우미입니다.\n\n편하게 보니라고 불러주세요.",
      speechText:
        "저는 보니에요. 국가별 이슈와 날씨를 도와드리는 AI 도우미입니다.",
      actions: INFO_MODAL_ACTIONS,
    };
  }

  if (intent.type === "GREETING") {
    return {
      text: '안녕하세요. 국가별 이슈와 날씨를 빠르게 안내해드릴게요.\n\n"오늘 주요 이슈 보여줘", "서울 날씨 어때?", "나에게 중요한 이슈 보여줘"처럼 입력해 보세요.',
      speechText: buildGreetingSpeechText(),
      actions: INFO_MODAL_ACTIONS,
    };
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
        text: `어느 지역의 날씨가 궁금한지 알려주세요.\n\n예를 들어 ${SUPPORTED_REQUEST_EXAMPLES[2]}처럼 입력하면 바로 확인해드릴게요.`,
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
      actions: [
        createInfoModalAction("같은 지역 다시 보기", "weather", {
          weatherLocationName: intent.locationName,
          weatherSelectedDateKey: intent.dateKey,
        }),
      ],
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

  if (intent.type === "WORLD_TOP_ISSUE") {
    return {
      text: "지금 확인할 만한 주요 글로벌 이슈를 준비했습니다.",
      speechText: buildWorldTopIssueSpeechText(),
      actions: [
        createInfoModalAction("주요 이슈 다시 보기", "world_top_issues"),
      ],
    };
  }

  return {
    text: `아직 이 요청은 처리할 수 없습니다. 아래와 같은 요청을 지원하고 있어요.\n${formatSupportedRequestExamples()}`,
    speechText:
      "현재는 주요 이슈, 맞춤 이슈, 국가별 이슈, 날씨 요청을 안내할 수 있어요.",
    actions: INFO_MODAL_ACTIONS,
  };
}
