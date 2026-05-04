package zigubon.backend.domain.chatbot.service;

import java.util.List;
import org.springframework.stereotype.Service;
import zigubon.backend.domain.ai.dto.request.AiChatIntentRequest;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse.AiChatIntentAction;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.chatbot.dto.response.ChatbotOrchestrateResponse;
import zigubon.backend.domain.chatbot.dto.response.ChatbotOrchestrateResponse.ChatbotActionDecision;
import zigubon.backend.domain.chatbot.dto.response.ChatbotOrchestrateResponse.ChatbotActionPolicyResponse;
import zigubon.backend.domain.chatbot.service.ChatbotActionPolicyRegistry.ChatbotActionPolicy;

@Service
public class ChatbotOrchestratorService {

  private final AiGatewayService aiGatewayService;
  private final ChatbotActionPolicyRegistry actionPolicyRegistry;

  public ChatbotOrchestratorService(
    AiGatewayService aiGatewayService,
    ChatbotActionPolicyRegistry actionPolicyRegistry
  ) {
    this.aiGatewayService = aiGatewayService;
    this.actionPolicyRegistry = actionPolicyRegistry;
  }

  public ChatbotOrchestrateResponse orchestrate(
    AiChatIntentRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    AiChatIntentResponse aiResponse = aiGatewayService.parseChatIntent(
      payload,
      requestId,
      traceId,
      userId
    );

    List<ChatbotActionDecision> actions = aiResponse
      .actions()
      .stream()
      .map(this::toActionDecision)
      .toList();

    return new ChatbotOrchestrateResponse(
      actions,
      aiResponse.confidence(),
      aiResponse.fallback_recommended(),
      "backend-orchestrator:" + aiResponse.source()
    );
  }

  private ChatbotActionDecision toActionDecision(AiChatIntentAction action) {
    ChatbotActionPolicy policy = actionPolicyRegistry.resolve(action);
    return new ChatbotActionDecision(
      action.intent(),
      action.raw_segment(),
      action.params(),
      new ChatbotActionPolicyResponse(
        policy.actionId(),
        policy.riskLevel(),
        policy.confirmationRequired(),
        policy.confirmationMessage()
      )
    );
  }
}
