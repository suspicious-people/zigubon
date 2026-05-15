import { isIssueCapabilityQuestion } from "@/features/main/components/chatbot/intent/chatbot.intent";
import {
  answerGeneralQuestion,
  answerIssueQuestion,
  fetchIssueRelatedVideos,
} from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import type {
  ChatAction,
  ChatbotRunResult,
} from "@/features/main/components/chatbot/core/chatbot.types";
import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { UseChatbotIntentRunnerOptions } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
import {
  buildIssueCapabilityReply,
  buildIssueQaFallbackReply,
  resolveIssueQaIntentTarget,
} from "@/features/main/components/chatbot/hooks/useChatbotIssueRunner.helpers";

const ISSUE_BACKGROUND_REQUEST_REGEX = /(배경|원인|왜|이유|전개|일어난)/;
const ISSUE_VIDEO_REQUEST_REGEX =
  /((?:이슈\s*)?관련\s*(영상|동영상|비디오|유튜브|youtube)\s*$|(관련|추천|이슈|해당\s*이슈|이\s*이슈|그\s*이슈).*(영상|동영상|비디오|유튜브|youtube).*(보여줘|보여\s*줘|열어줘|열어\s*줘|찾아줘|찾아\s*줘|틀어줘|틀어\s*줘|재생해줘|재생해\s*줘|추천해줘|추천해\s*줘|목록|리스트|더보기|더\s*보기)|(?:영상|동영상|비디오|유튜브|youtube).*(관련|추천|이슈|해당\s*이슈|이\s*이슈|그\s*이슈).*(보여줘|보여\s*줘|열어줘|열어\s*줘|찾아줘|찾아\s*줘|틀어줘|틀어\s*줘|재생해줘|재생해\s*줘|추천해줘|추천해\s*줘|목록|리스트|더보기|더\s*보기)|(?:영상|동영상|비디오|유튜브|youtube).*(보여줘|보여\s*줘|열어줘|열어\s*줘|찾아줘|찾아\s*줘|틀어줘|틀어\s*줘|재생해줘|재생해\s*줘|추천해줘|추천해\s*줘|목록|리스트|더보기|더\s*보기))/i;
const RELATED_VIDEO_DISPLAY_LIMIT = 10;
const DEFAULT_PERSPECTIVE_COUNTRIES = [
  { countryCode: "USA", countryName: "미국" },
  { countryCode: "JPN", countryName: "일본" },
  { countryCode: "CHN", countryName: "중국" },
  { countryCode: "TWN", countryName: "대만" },
];
const ISSUE_PERSPECTIVE_REQUEST_REGEX =
  /(반응|관점|시각|입장|대응|어떻게\s*(봐|보는|생각)|에서는|에선)/;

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

function buildIssueQaFollowUpActions(
  resolvedIntent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
  mode: "summary" | "background",
): ChatAction[] {
  if (!resolvedIntent.country || !resolvedIntent.issueNumber) {
    return [];
  }

  const issuePrefix = `${resolvedIntent.country.countryName} ${resolvedIntent.issueNumber}번 이슈`;
  const summaryInput = `${issuePrefix} 요약해줘`;
  const backgroundInput = `${issuePrefix} 배경 알려줘`;
  const relatedVideoInput = `${issuePrefix} 관련 영상 보여줘`;
  const perspectiveCountry = resolvePerspectiveCountry(resolvedIntent);
  const perspectiveInput = `${issuePrefix} ${perspectiveCountry.countryName}에서는 어떻게 보는지 궁금해`;
  const perspectiveAction = createIssueFollowUpAction(
    `${perspectiveCountry.countryName} 반응 보기`,
    perspectiveInput,
  );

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
        text: '어떤 이슈에 대해 궁금한가요? 먼저 화면에서 이슈를 선택하거나, 예를 들어 "한국 4번 이슈 배경이 뭐야?"처럼 이슈 순번을 함께 알려주세요.',
        speechText:
          "어떤 이슈에 대해 궁금한가요? 먼저 이슈를 선택하거나 이슈 순번을 함께 알려주세요.",
      },
    };
  }

  const targetTitle =
    resolvedIntent.subIssue?.title ?? resolvedIntent.issue.title;
  const targetPerspectiveCountry = resolvePerspectiveCountry(resolvedIntent);
  const isBackgroundRequest = ISSUE_BACKGROUND_REQUEST_REGEX.test(
    intent.rawInput,
  );
  const isVideoRequest = ISSUE_VIDEO_REQUEST_REGEX.test(intent.rawInput);
  const isPerspectiveRequest = ISSUE_PERSPECTIVE_REQUEST_REGEX.test(
    intent.rawInput,
  );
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
      options.setActiveCountryId(resolvedIntent.country.countryId);
      options.rememberIntentContext(resolvedIntent);

      const relatedVideos = limitRelatedVideos(response.data.relatedVideos);
      const relatedVideoCount = relatedVideos.length;

      return {
        handled: true,
        botReply: {
          text:
            relatedVideoCount > 0
              ? `"${targetTitle}" 관련 영상 ${relatedVideoCount}개를 오른쪽 패널에 열었습니다.`
              : `"${targetTitle}" 관련 영상을 아직 찾지 못했습니다.`,
          speechText:
            relatedVideoCount > 0
              ? `${targetTitle} 관련 영상을 열었습니다.`
              : `${targetTitle} 관련 영상을 아직 찾지 못했습니다.`,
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
    options.setActiveCountryId(resolvedIntent.country.countryId);
    options.rememberIntentContext(resolvedIntent);

    if (isPerspectiveRequest) {
      const answer = response.data.answer.trim();
      const sourceLinks = formatPerspectiveSourceLinks(response.data.sources);
      return {
        handled: true,
        botReply: {
          text: sourceLinks ? `${answer}\n\n참고 기사:\n${sourceLinks}` : answer,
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
