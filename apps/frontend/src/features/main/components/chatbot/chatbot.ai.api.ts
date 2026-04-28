import { requestBff } from "@/lib/api-client";
import type {
  LlmIntentParseRequest,
  LlmIntentParseResponse,
} from "@/features/main/components/chatbot/chatbot.ai.types";

export function parseChatIntentWithAi(
  payload: LlmIntentParseRequest,
  traceId?: string,
) {
  return requestBff<LlmIntentParseResponse>("/chat/intent", {
    method: "POST",
    headers: traceId
      ? {
          "x-chatbot-trace-id": traceId,
        }
      : undefined,
    body: JSON.stringify(payload),
  });
}
