import { isIssueCapabilityQuestion } from "@/features/main/components/chatbot/intent/chatbot.intent";
import { getCountryPerspectiveSearchCountriesFromApi } from "@/features/country/api.client";
import { fetchPersonalizedIssueSummary } from "@/features/issue/api.client";
import type { CountryPerspectiveSearchCountry } from "@/features/country/types";
import {
  answerGeneralQuestion,
  answerIssueQuestion,
  fetchIssueRelatedVideos,
} from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import type {
  ChatAction,
  ChatbotRunResult,
} from "@/features/main/components/chatbot/core/chatbot.types";
import { formatKoreanOrdinalNumber } from "@/features/main/components/chatbot/intent/chatbot.ordinal";
import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { UseChatbotIntentRunnerOptions } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
import {
  buildIssueCapabilityReply,
  buildIssueQaFallbackReply,
  resolveIssueQaIntentTarget,
} from "@/features/main/components/chatbot/hooks/useChatbotIssueRunner.helpers";

const RELATED_VIDEO_DISPLAY_LIMIT = 10;
const DEFAULT_PERSPECTIVE_COUNTRIES = [
  { countryCode: "USA", countryName: "미국" },
  { countryCode: "JPN", countryName: "일본" },
  { countryCode: "CHN", countryName: "중국" },
  { countryCode: "TWN", countryName: "대만" },
];
const ISSUE_PERSPECTIVE_COUNTRY_LIST_REQUEST_REGEX =
  /(지원\s*(국가|나라)|국가\s*목록|나라\s*목록)/;
const PERSPECTIVE_COUNTRY_GUIDE_FALLBACK: CountryPerspectiveSearchCountry[] = [
  {
    countryCode: "USA",
    iso2: "US",
    name: "미국",
    nameEn: "United States",
    searchLang: "en",
    braveCountryCode: "US",
  },
  {
    countryCode: "GBR",
    iso2: "GB",
    name: "영국",
    nameEn: "United Kingdom",
    searchLang: "en",
    braveCountryCode: "GB",
  },
  {
    countryCode: "JPN",
    iso2: "JP",
    name: "일본",
    nameEn: "Japan",
    searchLang: "jp",
    braveCountryCode: "JP",
  },
  {
    countryCode: "IRN",
    iso2: "IR",
    name: "이란",
    nameEn: "Iran",
    searchLang: "en",
    braveCountryCode: null,
  },
];
const PERSPECTIVE_GUIDE_ACTION_COUNTRY_PRIORITY = [
  "GBR",
  "IRN",
  "JPN",
  "USA",
  "CHL",
  "CHN",
  "KOR",
];

function limitRelatedVideos<T>(videos: T[]) {
  return videos.slice(0, RELATED_VIDEO_DISPLAY_LIMIT);
}

function createIssueFollowUpAction(
  label: string,
  inputText: string,
): ChatAction {
  return {
    kind: "follow-up-intent",
    label,
    inputText,
  };
}

async function fetchPerspectiveGuideCountries() {
  try {
    const response = await getCountryPerspectiveSearchCountriesFromApi();
    if (response.success && response.data?.length) {
      return response.data;
    }
  } catch {
    return PERSPECTIVE_COUNTRY_GUIDE_FALLBACK;
  }

  return PERSPECTIVE_COUNTRY_GUIDE_FALLBACK;
}

function formatPerspectiveCountryNames(
  countries: CountryPerspectiveSearchCountry[],
) {
  return countries.map((country) => country.name).join(", ");
}

function buildPerspectiveGuideActions(
  resolvedIntent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
  countries: CountryPerspectiveSearchCountry[],
  options: { includeCountryListAction?: boolean } = {},
) {
  if (!resolvedIntent.country || !resolvedIntent.issueNumber) {
    return [];
  }

  const issuePrefix = `${resolvedIntent.country.countryName} ${formatKoreanOrdinalNumber(resolvedIntent.issueNumber)} 이슈`;
  const countryReactionActions = [...countries]
    .filter(
      (country) => country.countryCode !== resolvedIntent.country?.countryId,
    )
    .sort((left, right) => {
      const leftIndex = PERSPECTIVE_GUIDE_ACTION_COUNTRY_PRIORITY.indexOf(
        left.countryCode,
      );
      const rightIndex = PERSPECTIVE_GUIDE_ACTION_COUNTRY_PRIORITY.indexOf(
        right.countryCode,
      );
      const normalizedLeftIndex =
        leftIndex === -1 ? Number.POSITIVE_INFINITY : leftIndex;
      const normalizedRightIndex =
        rightIndex === -1 ? Number.POSITIVE_INFINITY : rightIndex;
      return normalizedLeftIndex - normalizedRightIndex;
    })
    .slice(0, 4)
    .map((country) =>
      createIssueFollowUpAction(
        `${country.name} 반응 보기`,
        `${issuePrefix} ${country.name}에서는 어떻게 보는지 궁금해`,
      ),
    );

  if (options.includeCountryListAction === false) {
    return countryReactionActions;
  }

  return [
    createIssueFollowUpAction(
      "지원 국가 보기",
      `${issuePrefix} 지원 국가 보기`,
    ),
    ...countryReactionActions,
  ];
}

async function buildPerspectiveGuideReply(
  resolvedIntent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
): Promise<ChatbotRunResult> {
  const targetTitle =
    resolvedIntent.subIssue?.title ??
    resolvedIntent.issue?.title ??
    "선택한 이슈";
  const issuePrefix =
    resolvedIntent.country && resolvedIntent.issueNumber
      ? `${resolvedIntent.country.countryName} ${formatKoreanOrdinalNumber(resolvedIntent.issueNumber)} 이슈`
      : "이 이슈";
  const countries = await fetchPerspectiveGuideCountries();

  return {
    handled: true,
    botReply: {
      text:
        `"${targetTitle}"에 대해 나라별 반응을 물어볼 수 있어요.\n\n` +
        `명령어 예시:\n` +
        `- ${issuePrefix} 영국에서는 어떻게 보는지 궁금해\n` +
        `- ${issuePrefix} 이란 반응 보여줘\n` +
        `- ${issuePrefix} 일본 입장 알려줘\n\n` +
        `지원 국가는 "지원 국가 보기"라고 물어보면 따로 보여드릴게요.`,
      speechText:
        "각국의 반응은 나라 이름과 반응, 관점, 입장 같은 말을 함께 붙여 물어볼 수 있어요.",
      actions: buildPerspectiveGuideActions(resolvedIntent, countries),
    },
  };
}

async function buildPerspectiveCountryListReply(
  resolvedIntent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
): Promise<ChatbotRunResult> {
  const countries = await fetchPerspectiveGuideCountries();
  const countryNames = formatPerspectiveCountryNames(countries);

  return {
    handled: true,
    botReply: {
      text: `각국의 반응을 물어볼 수 있는 지원 국가예요.\n\n${countryNames}`,
      speechText:
        "각국의 반응을 물어볼 수 있는 지원 국가 목록을 화면에 표시했어요.",
      actions: buildPerspectiveGuideActions(resolvedIntent, countries, {
        includeCountryListAction: false,
      }),
    },
  };
}

function buildIssueQaFollowUpActions(
  resolvedIntent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
  mode: "summary" | "background" | "video",
): ChatAction[] {
  if (!resolvedIntent.country || !resolvedIntent.issueNumber) {
    return [];
  }

  const issuePrefix = `${resolvedIntent.country.countryName} ${formatKoreanOrdinalNumber(resolvedIntent.issueNumber)} 이슈`;
  const summaryInput = `${issuePrefix} 요약해줘`;
  const backgroundInput = `${issuePrefix} 배경 알려줘`;
  const relatedVideoInput = `${issuePrefix} 관련 영상 보여줘`;
  const perspectiveAction = createIssueFollowUpAction(
    "각국의 반응 보기",
    "각국의 반응 보기",
  );
  const closeVideoAction = createIssueFollowUpAction(
    "영상 닫기",
    "영상 닫아줘",
  );
  const closeChatbotAction = createIssueFollowUpAction(
    "챗봇 닫기",
    "챗봇 닫아줘",
  );

  if (mode === "video") {
    return [
      createIssueFollowUpAction("첫번째 영상 틀어줘", "첫번째 영상 틀어줘"),
      closeVideoAction,
      closeChatbotAction,
      perspectiveAction,
    ];
  }

  return mode === "summary"
    ? [
        createIssueFollowUpAction(backgroundInput, backgroundInput),
        createIssueFollowUpAction(relatedVideoInput, relatedVideoInput),
        perspectiveAction,
      ]
    : [
        createIssueFollowUpAction(summaryInput, summaryInput),
        createIssueFollowUpAction(relatedVideoInput, relatedVideoInput),
        perspectiveAction,
      ];
}

function resolvePerspectiveCountry(
  resolvedIntent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
) {
  const currentCountryId = resolvedIntent.country?.countryId;
  const target = resolvedIntent.subIssue ?? resolvedIntent.issue;
  const relatedCountry = target?.relatedCountries?.find(
    (candidate) => candidate.countryCode !== currentCountryId,
  );
  if (relatedCountry?.countryCode && relatedCountry.countryName) {
    return {
      countryCode: relatedCountry.countryCode,
      countryName: relatedCountry.countryName,
    };
  }

  return (
    DEFAULT_PERSPECTIVE_COUNTRIES.find(
      (candidate) => candidate.countryCode !== currentCountryId,
    ) ?? DEFAULT_PERSPECTIVE_COUNTRIES[0]
  );
}

function compactIssueText(value?: string | null) {
  const normalized = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!normalized) {
    return "현재 화면에 표시된 요약 정보가 아직 충분하지 않습니다.";
  }

  return normalized.length > 360
    ? `${normalized.slice(0, 360).trimEnd()}...`
    : normalized;
}

function buildPersonalizedImpactFallbackText(targetTitle: string) {
  return `"${targetTitle}"에 대한 내 맞춤 분석을 아직 준비하지 못했습니다. 로그인 상태와 프로필 설정을 확인한 뒤 다시 물어봐 주세요.`;
}

function formatPerspectiveSourceLinks(
  sources: Array<{
    title: string;
    url: string | null;
    sourceName: string | null;
  }>,
) {
  if (sources.length === 0) {
    return "";
  }

  return sources
    .filter((source) => source?.url)
    .slice(0, 3)
    .map((source, index) => {
      const sourceName = source.sourceName ? ` (${source.sourceName})` : "";
      return `${index + 1}. ${source.title}${sourceName}\n${source.url}`;
    })
    .join("\n");
}

export async function runIssueQaIntent(
  options: UseChatbotIntentRunnerOptions,
  intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
  traceId: string,
): Promise<ChatbotRunResult> {
  const resolvedIntent = await resolveIssueQaIntentTarget(
    intent,
    options.selectedDateTimeIso,
  );

  if (!resolvedIntent.country || !resolvedIntent.issue) {
    return {
      handled: false,
      botReply: {
        text: '어떤 이슈에 대해 궁금한가요? 먼저 화면에서 이슈를 선택하거나, 예를 들어 "한국 네번째 이슈 배경이 뭐야?"처럼 이슈 순번을 함께 알려주세요.',
        speechText:
          "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택하거나 이슈 순번을 함께 알려주세요.",
      },
    };
  }

  const targetTitle =
    resolvedIntent.subIssue?.title ?? resolvedIntent.issue.title;
  const targetPerspectiveCountry = resolvePerspectiveCountry(resolvedIntent);
  const isBackgroundRequest = resolvedIntent.qaMode === "background";
  const isPersonalizedImpactRequest = resolvedIntent.qaMode === "personalized";
  const isVideoRequest = resolvedIntent.qaMode === "video";
  const isPerspectiveRequest = resolvedIntent.qaMode === "perspective";
  const isPerspectiveGuideRequest =
    resolvedIntent.qaMode === "perspective-guide" &&
    !resolvedIntent.targetCountryCode;

  if (isPersonalizedImpactRequest) {
    options.requestIssueFocus({
      countryId: resolvedIntent.country.countryId,
      issueId: resolvedIntent.issue.id,
    });
    options.requestRightPanelScroll("personalized");
    options.setActiveCountryId(resolvedIntent.country.countryId);
    options.rememberIntentContext(resolvedIntent);

    if (!options.isLoggedIn) {
      return {
        handled: true,
        botReply: {
          text: "내 맞춤 분석은 로그인 후 사용할 수 있어요.\n\n오른쪽 패널의 맞춤 분석 영역을 열어둘게요.",
          speechText: "내 맞춤 분석은 로그인 후 사용할 수 있어요.",
        },
      };
    }

    try {
      const startedAt = performance.now();
      const response = await fetchPersonalizedIssueSummary(
        resolvedIntent.subIssue?.id ?? resolvedIntent.issue.id,
      );
      options.logChatbotTiming(traceId, "personalized_issue_summary_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        success: response.success,
        has_data: Boolean(response.data?.content),
      });

      const content = response.data?.content?.trim();
      if (!response.success || !content) {
        const fallbackText = buildPersonalizedImpactFallbackText(targetTitle);
        return {
          handled: true,
          botReply: {
            text: fallbackText,
            speechText: fallbackText,
          },
        };
      }

      return {
        handled: true,
        botReply: {
          text: `"${targetTitle}" 내 맞춤 분석입니다.\n\n${content}`,
          speechText: `${targetTitle} 내 맞춤 분석입니다. ${content}`,
          actions: buildIssueQaFollowUpActions(resolvedIntent, "summary"),
        },
      };
    } catch {
      options.logChatbotTiming(traceId, "personalized_issue_summary_failed");
      const fallbackText = buildPersonalizedImpactFallbackText(targetTitle);
      return {
        handled: true,
        botReply: {
          text: fallbackText,
          speechText: fallbackText,
        },
      };
    }
  }

  if (isPerspectiveGuideRequest) {
    options.requestIssueFocus({
      countryId: resolvedIntent.country.countryId,
      issueId: resolvedIntent.issue.id,
    });
    options.setActiveCountryId(resolvedIntent.country.countryId);
    options.rememberIntentContext(resolvedIntent);

    if (ISSUE_PERSPECTIVE_COUNTRY_LIST_REQUEST_REGEX.test(intent.rawInput)) {
      return buildPerspectiveCountryListReply(resolvedIntent);
    }

    return buildPerspectiveGuideReply(resolvedIntent);
  }

  const requestPayload = {
    countryCode: resolvedIntent.country.countryId,
    issueId: resolvedIntent.issue.id,
    issueTitle: resolvedIntent.issue.title,
    subIssueId: resolvedIntent.subIssue?.id ?? null,
    subIssueTitle: resolvedIntent.subIssue?.title ?? null,
    targetCountryCode:
      resolvedIntent.targetCountryCode ??
      (isPerspectiveRequest ? targetPerspectiveCountry.countryCode : null),
    targetCountryName:
      resolvedIntent.targetCountryName ??
      (isPerspectiveRequest ? targetPerspectiveCountry.countryName : null),
    question: intent.rawInput,
    asOf: options.selectedDateTimeIso,
  };

  try {
    if (isVideoRequest) {
      const startedAt = performance.now();
      const response = await fetchIssueRelatedVideos(requestPayload, traceId);
      options.logChatbotTiming(traceId, "issue_related_videos_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        success: response.success,
        related_videos: response.data?.relatedVideos?.length ?? 0,
      });

      if (!response.success || !response.data) {
        return {
          handled: false,
          botReply: buildIssueQaFallbackReply(resolvedIntent),
        };
      }

      options.requestIssueFocus({
        countryId: resolvedIntent.country.countryId,
        issueId: resolvedIntent.issue.id,
      });
      options.requestRightPanelScroll("summary");
      options.setActiveCountryId(resolvedIntent.country.countryId);
      options.rememberIntentContext(resolvedIntent);

      const relatedVideos = limitRelatedVideos(response.data.relatedVideos);
      const relatedVideoCount = relatedVideos.length;

      return {
        handled: true,
        botReply: {
          text:
            relatedVideoCount > 0
              ? `"${targetTitle}" 관련 영상 ${relatedVideoCount}개를 오른쪽 패널에 열었습니다.\n\n닫을 때는 "영상 닫아줘"라고 말하면 됩니다.`
              : `"${targetTitle}" 관련 영상을 아직 찾지 못했습니다.`,
          speechText:
            relatedVideoCount > 0
              ? `${targetTitle} 관련 영상을 열었습니다.`
              : `${targetTitle} 관련 영상을 아직 찾지 못했습니다.`,
          actions:
            relatedVideoCount > 0
              ? buildIssueQaFollowUpActions(resolvedIntent, "video")
              : buildIssueQaFollowUpActions(resolvedIntent, "summary"),
          relatedVideos,
        },
        ...(relatedVideoCount > 0
          ? {
              relatedVideoPlayback: {
                mode: "list" as const,
              },
            }
          : {}),
      };
    }

    const startedAt = performance.now();
    const response = await answerIssueQuestion(requestPayload, traceId);
    options.logChatbotTiming(traceId, "issue_qa_done", {
      elapsed_ms: (performance.now() - startedAt).toFixed(1),
      success: response.success,
      has_data: Boolean(response.data?.answer),
    });

    if (!response.success || !response.data?.answer) {
      return {
        handled: false,
        botReply: buildIssueQaFallbackReply(resolvedIntent),
      };
    }

    options.requestIssueFocus({
      countryId: resolvedIntent.country.countryId,
      issueId: resolvedIntent.issue.id,
    });
    options.requestRightPanelScroll(
      isBackgroundRequest ? "background" : "summary",
    );
    options.setActiveCountryId(resolvedIntent.country.countryId);
    options.rememberIntentContext(resolvedIntent);

    if (isPerspectiveRequest) {
      const answer = response.data.answer.trim();
      const sourceLinks = formatPerspectiveSourceLinks(response.data.sources);
      return {
        handled: true,
        botReply: {
          text: sourceLinks
            ? `${answer}\n\n참고 기사:\n${sourceLinks}`
            : answer,
          speechText: answer,
        },
      };
    }

    if (!isBackgroundRequest) {
      const summary = compactIssueText(
        resolvedIntent.subIssue?.summary ??
          resolvedIntent.subIssue?.detail ??
          resolvedIntent.issue.summary,
      );
      const followUpText =
        "이어서 이 이슈의 배경을 말해주거나 관련 영상을 보여줄 수 있어요.";

      return {
        handled: true,
        botReply: {
          text: `"${targetTitle}" 요약입니다.\n\n${summary}\n\n${followUpText}`,
          speechText: `${targetTitle} 요약입니다. ${summary} ${followUpText}`,
          actions: buildIssueQaFollowUpActions(resolvedIntent, "summary"),
        },
      };
    }

    const background = compactIssueText(
      resolvedIntent.subIssue?.background ?? resolvedIntent.issue.background,
    );

    return {
      handled: true,
      botReply: {
        text: `"${targetTitle}" 배경입니다.\n\n${background}\n\n이슈 요약을 다시 말해주거나 관련 영상을 보여줄 수 있어요.`,
        speechText: `${targetTitle} 배경입니다. ${background} 이슈 요약이나 관련 영상도 보여드릴 수 있어요.`,
        actions: buildIssueQaFollowUpActions(resolvedIntent, "background"),
      },
    };
  } catch {
    options.logChatbotTiming(traceId, "issue_qa_failed", {
      country: resolvedIntent.country.countryId,
      issue_id: resolvedIntent.issue.id,
    });

    return {
      handled: false,
      botReply: buildIssueQaFallbackReply(resolvedIntent),
    };
  }
}

export async function runGeneralQaIntent(
  options: UseChatbotIntentRunnerOptions,
  intent: Extract<ChatIntent, { type: "GENERAL_QA" }>,
  traceId: string,
): Promise<ChatbotRunResult> {
  if (isIssueCapabilityQuestion(intent.rawInput)) {
    options.rememberIntentContext(intent);

    return {
      handled: true,
      botReply: buildIssueCapabilityReply(options.countryCatalogById),
    };
  }

  try {
    const startedAt = performance.now();
    const response = await answerGeneralQuestion(
      {
        question: intent.rawInput,
      },
      traceId,
    );
    options.logChatbotTiming(traceId, "general_qa_done", {
      elapsed_ms: (performance.now() - startedAt).toFixed(1),
      success: response.success,
      has_data: Boolean(response.data?.answerText),
    });

    if (!response.success || !response.data?.answerText) {
      throw new Error("General QA response is empty.");
    }

    options.rememberIntentContext(intent);

    return {
      handled: true,
      botReply: {
        text: response.data.answerText,
        speechText: response.data.speechText || response.data.answerText,
      },
    };
  } catch {
    options.logChatbotTiming(traceId, "general_qa_failed");
    return {
      handled: false,
      botReply: {
        text: "일반 설명 답변을 준비하지 못했습니다. 이슈, 날씨, 현재 화면과 연결된 질문으로 다시 물어봐 주세요.",
        speechText:
          "일반 설명 답변을 준비하지 못했습니다. 이슈나 날씨와 연결된 질문으로 다시 물어봐 주세요.",
      },
    };
  }
}
