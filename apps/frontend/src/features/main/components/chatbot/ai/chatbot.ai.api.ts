import { requestBackend } from "@/lib/api-client";
import type {
  LlmIntentParseApiResponse,
  LlmIntentParseRequest,
  LlmIntentParseResponse,
} from "@/features/main/components/chatbot/ai/chatbot.ai.types";

export function parseChatIntentWithAi(
  payload: LlmIntentParseRequest,
  traceId?: string,
) {
  return requestBackend<LlmIntentParseApiResponse>("/api/ai/chat/intent", {
    method: "POST",
    headers: traceId
      ? {
          "x-chatbot-trace-id": traceId,
        }
      : undefined,
    body: JSON.stringify(payload),
  }).then((response) => {
    if (!response.success || !response.data) {
      throw new Error(response.error?.message ?? "AI intent parse failed");
    }
    return response.data satisfies LlmIntentParseResponse;
  });
}
