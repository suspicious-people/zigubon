import type { ChatIntent } from "@/features/main/components/chatbot/chatbot.intent.types";
import type { InfoModalType } from "@/store/ui-store";
import type {
  ChatAction,
  ChatInputSource,
  ChatMessage,
} from "@/features/main/components/chatbot/chatbot.types";
import type { CountryCatalogItem } from "@/features/main/components/chatbot/chatbot.intent.types";
import type { IssueData } from "@/features/main/components/globe.types";
import type { InfoModalPayload } from "@/store/ui-store";

const SUPPORTED_REQUEST_EXAMPLES = [
  '"개인 맞춤 이슈 보여줘"',
  '"세계 Top 이슈 열어줘"',
  '"서울 날씨 알려줘"',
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
  createInfoModalAction("세계 Top 이슈 열기", "world_top_issues"),
  createInfoModalAction("맞춤 이슈 열기", "personalized_issues"),
  createInfoModalAction("날씨 정보 열기", "weather"),
];

export const INFO_MODAL_LABELS: Record<InfoModalType, string> = {
  world_top_issues: "세계 Top 이슈",
  personalized_issues: "맞춤 이슈",
  weather: "날씨 정보",
};

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "chatbot-welcome",
    role: "bot",
    text: '안녕하세요. 세계 이슈, 맞춤 이슈, 날씨 정보를 빠르게 찾아드릴게요.\n\n"지금 세계에서 큰 이슈 뭐야?", "서울 날씨 알려줘", "미국 2번 이슈 보여줘"처럼 편하게 물어보세요.',
    actions: INFO_MODAL_ACTIONS,
  },
];

export function createMessage(
  role: ChatMessage["role"],
  text: string,
  actions?: ChatAction[],
  options?: {
    source?: ChatInputSource;
  },
): ChatMessage {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    actions,
    source: options?.source,
  };
}

export function formatIssueList(countryName: string, issues: IssueData[]) {
  const issueLines = issues
    .map((issue, index) => `${index + 1}. ${issue.title}`)
    .join("\n");

  return `${countryName}에서 지금 확인할 수 있는 이슈 목록입니다.\n${issueLines}\n\n원하면 "2번 이슈 보여줘" 또는 "반도체 이슈 보여줘"처럼 이어서 말해 주세요.`;
}

export function buildIssueActions(country: CountryCatalogItem): ChatAction[] {
  return country.issues.map((issue, index) => ({
    kind: "issue-focus",
    label: `${index + 1}번`,
    countryId: country.countryId,
    countryName: country.countryName,
    issueId: issue.id,
    issueTitle: issue.title,
  }));
}

export function buildIssueOpenReply(
  country: CountryCatalogItem,
  issue: IssueData,
  issueNumber: number,
) {
  return {
    text: `${country.countryName}의 ${issueNumber}번 이슈 "${issue.title}"를 열었어요.\n\n${issue.summary}\n\n오른쪽 패널에서 상세 설명과 관련 정보까지 이어서 확인할 수 있어요.`,
    actions: buildIssueActions(country),
  };
}

export function buildIssueNotFoundReply(country: CountryCatalogItem) {
  return {
    text: `요청한 이슈를 ${country.countryName} 목록에서 바로 찾지 못했어요.\n\n${formatIssueList(country.countryName, country.issues)}`,
    actions: buildIssueActions(country),
  };
}

export function buildCountrySelectionReply() {
  return {
    text: '어느 나라를 기준으로 볼지 먼저 알려주면 바로 연결할 수 있어요. 예를 들어 "미국 이슈 알려줘", "일본 2번 이슈 보여줘", "독일 반도체 이슈 설명해줘"처럼 말해 주세요.',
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
  if (intent.type === "GREETING") {
    return "인사";
  }

  if (intent.type === "CLOSE_MODAL") {
    return "창 닫기";
  }

  if (intent.type === "PERSONAL_ISSUE") {
    return "개인 맞춤 이슈";
  }

  if (intent.type === "WORLD_TOP_ISSUE") {
    return "세계 Top 이슈";
  }

  if (intent.type === "WEATHER") {
    return intent.locationName ? `${intent.locationName} 날씨` : "날씨";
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

  return "요청";
}

export function buildMultiIntentReply(params: {
  currentIntent: ChatIntent;
  pendingIntent: ChatIntent;
  pendingInputText: string;
  currentReply: Pick<ChatMessage, "text" | "actions">;
  currentHandled: boolean;
}): Pick<ChatMessage, "text" | "actions"> {
  const currentSummary = summarizeIntent(params.currentIntent);
  const pendingSummary = summarizeIntent(params.pendingIntent);
  const introText = params.currentHandled
    ? `요청이 2개 있어요.\n한 번에 하나씩 처리할 수 있어서 먼저 '${currentSummary}'를 보여드릴게요.\n'${pendingSummary}'는 이어서 바로 확인할 수 있어요.`
    : `요청이 2개 있어요.\n한 번에 하나씩 처리할 수 있어서 먼저 '${currentSummary}'부터 확인하고 있어요.\n지금 요청은 추가 정보가 더 필요해서, 원하면 '${pendingSummary}'를 먼저 볼 수 있어요.`;
  const followUpLabel = params.currentHandled
    ? `${pendingSummary} 이어서 보기`
    : `${pendingSummary} 먼저 보기`;

  return {
    text: `${introText}\n\n${params.currentReply.text}`,
    actions: [
      ...(params.currentReply.actions ?? []),
      createFollowUpIntentAction(followUpLabel, params.pendingInputText),
    ],
  };
}

export function buildModalReply(
  intent: ChatIntent,
): Pick<ChatMessage, "text" | "actions"> {
  if (intent.type === "GREETING") {
    return {
      text: '안녕하세요. 궁금한 세계 이슈나 날씨를 바로 찾아드릴게요.\n\n"세계 Top 이슈 보여줘", "서울 날씨 알려줘", "나한테 영향 있을 만한 이슈 있어?"처럼 말해 주세요.',
      actions: INFO_MODAL_ACTIONS,
    };
  }

  if (intent.type === "CLOSE_MODAL") {
    return {
      text: "열려 있는 창을 닫았어요.",
    };
  }

  if (intent.type === "WEATHER") {
    if (intent.needsLocation) {
      return {
        text: `날씨 요청으로 이해했어요. 어느 지역 날씨가 궁금한지 알려주면 바로 확인해드릴게요.\n\n예를 들어 ${SUPPORTED_REQUEST_EXAMPLES[2]}처럼 말해 주세요.`,
      };
    }

    return {
      text: `${intent.locationName} 기준으로 오늘 날씨를 열었어요.`,
      actions: [
        createInfoModalAction("같은 지역으로 다시 열기", "weather", {
          weatherLocationName: intent.locationName,
        }),
      ],
    };
  }

  if (intent.type === "PERSONAL_ISSUE") {
    return {
      text: "나에게 영향이 있을 만한 이슈를 확인할 수 있게 맞춤 이슈를 열었어요.",
      actions: [
        createInfoModalAction("맞춤 이슈 다시 열기", "personalized_issues"),
      ],
    };
  }

  if (intent.type === "WORLD_TOP_ISSUE") {
    return {
      text: "지금 주목할 만한 세계 Top 이슈를 열었어요.",
      actions: [
        createInfoModalAction("세계 Top 이슈 다시 열기", "world_top_issues"),
      ],
    };
  }

  return {
    text: `알 수 없는 요청으로 분류했어요. 현재 바로 연결할 수 있는 요청 예시는 아래와 같아요.\n${formatSupportedRequestExamples()}`,
    actions: INFO_MODAL_ACTIONS,
  };
}
