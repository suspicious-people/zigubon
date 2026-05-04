package zigubon.backend.domain.chatbot.dto.response;

import java.util.List;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse.AiChatIntentActionParams;

public record ChatbotOrchestrateResponse(
  List<ChatbotActionDecision> actions,
  double confidence,
  boolean fallbackRecommended,
  String source
) {
  public record ChatbotActionDecision(
    String intent,
    String rawSegment,
    AiChatIntentActionParams params,
    ChatbotActionPolicyResponse policy
  ) {}

  public record ChatbotActionPolicyResponse(
    String actionId,
    String riskLevel,
    boolean confirmationRequired,
    String confirmationMessage
  ) {}
}
