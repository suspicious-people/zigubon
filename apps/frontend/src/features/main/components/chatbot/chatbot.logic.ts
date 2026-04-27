import {
  COUNTRY_ISSUES,
  COUNTRY_NAME_KO,
} from "@/features/main/components/globe.constants";
import { buildFallbackCountryIssue } from "@/features/main/components/globe.helpers";
import type { IssueData } from "@/features/main/components/globe.types";
import type { InfoModalType } from "@/store/ui-store";
import type {
  ChatAction,
  ChatMessage,
  CountryCatalogItem,
  IssueMatchResult,
} from "@/features/main/components/chatbot/chatbot.types";

const COUNTRY_ALIAS_OVERRIDES: Record<string, string[]> = {
  KOR: ["한국", "남한", "코리아"],
  USA: ["미국", "usa", "us", "america", "unitedstates"],
  JPN: ["일본", "japan"],
  CHN: ["중국", "china"],
  GBR: ["영국", "uk", "britain", "unitedkingdom"],
};

const COUNTRY_REFERENCE_REGEX = /(그\s*나라|해당\s*나라|이\s*나라|이\s*국가)/;
const ISSUE_REFERENCE_REGEX =
  /(\d+\s*번)|(몇\s*번)|이슈|보여|알려|설명|궁금|무슨/;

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

export function buildCountryCatalog(): CountryCatalogItem[] {
  return Object.entries(COUNTRY_NAME_KO).map(([countryId, countryName]) => {
    const fallbackIssues =
      COUNTRY_ISSUES[countryId]?.issues ??
      buildFallbackCountryIssue(countryName, countryId).issues;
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
      issues: fallbackIssues,
    };
  });
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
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

export function resolveIssueFromInput(
  input: string,
  issues: IssueData[],
): IssueMatchResult {
  const issueNumberMatch = input.match(/(\d{1,2})\s*번/);
  if (issueNumberMatch) {
    const issueNumber = Number(issueNumberMatch[1]);
    const issue = issues[issueNumber - 1] ?? null;
    return {
      issue,
      issueNumber: issue ? issueNumber : null,
    };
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

  if (!bestMatch || bestScore === 0) {
    return {
      issue: null,
      issueNumber: null,
    };
  }

  return {
    issue: bestMatch,
    issueNumber: issues.findIndex((issue) => issue.id === bestMatch.id) + 1,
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

export function buildModalReply(
  input: string,
): Pick<ChatMessage, "text" | "actions"> {
  const normalized = input.trim().toLowerCase();

  if (normalized.includes("날씨") || normalized.includes("weather")) {
    return {
      text: "날씨 관련 요청으로 이해했어요. 실제 AI 응답 대신 모달 연결 흐름을 확인할 수 있게 준비해뒀어요.",
      actions: INFO_MODAL_ACTIONS.filter(
        (action) =>
          action.kind === "info-modal" && action.infoModalType === "weather",
      ),
    };
  }

  if (
    normalized.includes("맞춤") ||
    normalized.includes("개인") ||
    normalized.includes("personal")
  ) {
    return {
      text: "개인 맞춤 이슈 흐름으로 넘길 수 있는 형태예요. 아래 버튼으로 맞춤 이슈 모달 호출까지 같이 테스트할 수 있어요.",
      actions: INFO_MODAL_ACTIONS.filter(
        (action) =>
          action.kind === "info-modal" &&
          action.infoModalType === "personalized_issues",
      ),
    };
  }

  if (
    normalized.includes("top") ||
    normalized.includes("세계") ||
    normalized.includes("global")
  ) {
    return {
      text: "세계 이슈 관련 요청으로 보였어요. 현재 단계에서는 응답 말풍선과 정보 모달 호출 흐름을 함께 점검할 수 있어요.",
      actions: INFO_MODAL_ACTIONS.filter(
        (action) =>
          action.kind === "info-modal" &&
          action.infoModalType === "world_top_issues",
      ),
    };
  }

  return {
    text: "입력을 정상적으로 받았어요. 지금은 실제 AI 답변 대신 기본 대화 UI와 이후 연결될 의도 판별 전단계를 확인하는 상태예요. 나라 이름이나 이슈 번호를 포함하면 국가 이동과 이슈 열기 흐름도 같이 테스트할 수 있어요.",
    actions: INFO_MODAL_ACTIONS,
  };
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

export function getCountryFromContext(
  activeCountryId: string | null,
  countryCatalogById: Map<string, CountryCatalogItem>,
) {
  if (!activeCountryId) {
    return null;
  }

  return countryCatalogById.get(activeCountryId) ?? null;
}

export function hasCountryContextIntent(
  input: string,
  hasResolvedCountry: boolean,
) {
  return (
    hasResolvedCountry ||
    COUNTRY_REFERENCE_REGEX.test(input) ||
    ISSUE_REFERENCE_REGEX.test(input)
  );
}

export function isIssueIntent(input: string) {
  return ISSUE_REFERENCE_REGEX.test(input);
}

export function isCountryListIntent(input: string) {
  return /(궁금|이슈|목록|보여|알려|무슨)/.test(input);
}
