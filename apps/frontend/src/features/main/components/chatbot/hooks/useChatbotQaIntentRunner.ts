import { isIssueCapabilityQuestion } from "@/features/main/components/chatbot/intent/chatbot.intent";
import { answerGeneralQuestion, answerIssueQuestion } from "@/features/main/components/chatbot/ai/chatbot.qa.api";
import type { ChatbotRunResult } from "@/features/main/components/chatbot/core/chatbot.types";
import type { ChatIntent } from "@/features/main/components/chatbot/intent/chatbot.intent.types";
import type { UseChatbotIntentRunnerOptions } from "@/features/main/components/chatbot/hooks/useChatbotIntentRunner";
import {
  buildIssueCapabilityReply,
  buildIssueQaFallbackReply,
  buildIssueQaSpeechText,
  resolveIssueQaIntentTarget,
} from "@/features/main/components/chatbot/hooks/useChatbotIssueRunner.helpers";
export async function runIssueQaIntent(
  options: UseChatbotIntentRunnerOptions,
    intent: Extract<ChatIntent, { type: "ISSUE_QA" }>,
    traceId: string,
  ): Promise<ChatbotRunResult> {
    const resolvedIntent = await resolveIssueQaIntentTarget(
      intent,
      null,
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

    try {
      const startedAt = performance.now();
      const response = await answerIssueQuestion({
        countryCode: resolvedIntent.country.countryId,
        issueId: resolvedIntent.issue.id,
        issueTitle: resolvedIntent.issue.title,
        subIssueId: resolvedIntent.subIssue?.id ?? null,
        subIssueTitle: resolvedIntent.subIssue?.title ?? null,
        question: intent.rawInput,
      }, traceId);
      options.logChatbotTiming(traceId, "issue_qa_done", {
        elapsed_ms: (performance.now() - startedAt).toFixed(1),
        success: response.success,
        has_data: Boolean(response.data?.answer),
        related_videos: response.data?.relatedVideos?.length ?? 0,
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

      return {
        handled: true,
        botReply: {
          text: response.data.answer,
          speechText: buildIssueQaSpeechText(response.data.answer),
          relatedVideos: response.data.relatedVideos,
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
