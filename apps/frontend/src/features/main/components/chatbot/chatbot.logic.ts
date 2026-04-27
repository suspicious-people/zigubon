import type { ChatIntent } from "@/features/main/components/chatbot/chatbot.intent.types";
import type { InfoModalType } from "@/store/ui-store";
import type {
  ChatAction,
  ChatMessage,
} from "@/features/main/components/chatbot/chatbot.types";
import type { CountryCatalogItem } from "@/features/main/components/chatbot/chatbot.intent.types";
import type { IssueData } from "@/features/main/components/globe.types";

export const INFO_MODAL_ACTIONS: ChatAction[] = [
  {
    kind: "info-modal",
    label: "세계 Top 이슈 열기",
    infoModalType: "world_top_issues",
  },
  {
    kind: "info-modal",
    label: "맞춤 이슈 열기",
    infoModalType: "personalized_issues",
  },
  {
    kind: "info-modal",
    label: "날씨 정보 열기",
    infoModalType: "weather",
  },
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
    text: '안녕하세요. 지금은 챗봇 기본 UI를 테스트하는 단계예요. 메시지를 보내면 이후 의도 판별 흐름으로 넘길 수 있도록 사용자 입력과 챗봇 응답 형태를 먼저 확인할 수 있어요.\n\n나라 이름을 포함해 "미국이 궁금해", "일본 2번 이슈 보여줘", "해당 나라의 반도체 이슈 알려줘"처럼 말하면 국가 이동과 이슈 열기 흐름도 함께 테스트할 수 있어요.',
    actions: INFO_MODAL_ACTIONS,
  },
];

export function createMessage(
  role: ChatMessage["role"],
  text: string,
  actions?: ChatAction[],
): ChatMessage {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    actions,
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

export function buildModalReply(
  intent: ChatIntent,
): Pick<ChatMessage, "text" | "actions"> {
  if (intent.type === "WEATHER") {
    if (intent.needsLocation) {
      return {
        text: '날씨 요청으로 이해했어요. 어느 지역 날씨가 궁금한지 알려주면 이어서 연결할 수 있어요. 예를 들어 "서울 날씨 알려줘"처럼 말해 주세요.',
        actions: INFO_MODAL_ACTIONS.filter(
          (action) =>
            action.kind === "info-modal" && action.infoModalType === "weather",
        ),
      };
    }

    return {
      text: `${intent.locationName} 날씨 요청으로 이해했어요. 현재 단계에서는 실제 AI 응답 대신 날씨 모달 연결 흐름을 확인할 수 있게 준비해뒀어요.`,
      actions: INFO_MODAL_ACTIONS.filter(
        (action) =>
          action.kind === "info-modal" && action.infoModalType === "weather",
      ),
    };
  }

  if (intent.type === "PERSONAL_ISSUE") {
    return {
      text: "개인 맞춤 이슈 요청으로 이해했어요. 아래 버튼으로 맞춤 이슈 모달 호출까지 함께 테스트할 수 있어요.",
      actions: INFO_MODAL_ACTIONS.filter(
        (action) =>
          action.kind === "info-modal" &&
          action.infoModalType === "personalized_issues",
      ),
    };
  }

  if (intent.type === "WORLD_TOP_ISSUE") {
    return {
      text: "세계 Top 이슈 요청으로 이해했어요. 현재 단계에서는 응답 말풍선과 정보 모달 호출 흐름을 함께 점검할 수 있어요.",
      actions: INFO_MODAL_ACTIONS.filter(
        (action) =>
          action.kind === "info-modal" &&
          action.infoModalType === "world_top_issues",
      ),
    };
  }

  return {
    text: "알 수 없는 요청으로 분류했어요. 지금은 키워드 기반 의도 판별 단계라서, 맞춤 이슈·세계 Top 이슈·날씨·특정 나라 이슈처럼 요청해 주면 더 정확하게 연결할 수 있어요.",
    actions: INFO_MODAL_ACTIONS,
  };
}
