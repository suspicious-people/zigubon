package zigubon.backend.domain.chatbot.service;

import org.springframework.stereotype.Component;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse.AiChatIntentAction;

@Component
public class ChatbotActionPolicyRegistry {

  private static final String ACTION_LOGOUT = "LOGOUT";
  private static final String ACTION_CLEAR_CHAT_MESSAGES = "CLEAR_CHAT_MESSAGES";
  private static final String ACTION_DISABLE_VOICE_MODE = "DISABLE_VOICE_MODE";
  private static final String RISK_MEDIUM = "medium";

  public ChatbotActionPolicy resolve(AiChatIntentAction action) {
    String actionId = resolveActionId(action.intent());

    return switch (actionId) {
      case ACTION_LOGOUT -> new ChatbotActionPolicy(
        actionId,
        "high",
        true,
        "로그아웃할까요?"
      );
      case ACTION_CLEAR_CHAT_MESSAGES -> new ChatbotActionPolicy(
        actionId,
        RISK_MEDIUM,
        true,
        "채팅 기록을 모두 지울까요?"
      );
      case ACTION_DISABLE_VOICE_MODE -> new ChatbotActionPolicy(
        actionId,
        RISK_MEDIUM,
        true,
        "음성모드를 끌까요?"
      );
      case "CLOSE_MODAL_WITH_DIRTY_FORM" -> new ChatbotActionPolicy(
        actionId,
        RISK_MEDIUM,
        true,
        "작성 중인 내용이 사라질 수 있어요. 닫을까요?"
      );
      default -> new ChatbotActionPolicy(actionId, "low", false, null);
    };
  }

  private String resolveActionId(String intent) {
    if (intent == null) {
      return "UNKNOWN";
    }

    return switch (intent) {
      case "WEATHER" -> "OPEN_WEATHER_MODAL";
      case "PERSONAL_ISSUE", "WORLD_TOP_ISSUE" -> "OPEN_INFO_MODAL";
      case "COUNTRY_ISSUE_LIST" -> "OPEN_COUNTRY_ISSUES";
      case "COUNTRY_ISSUE_DETAIL" -> "OPEN_ISSUE_DETAIL";
      case "SUB_ISSUE_LIST" -> "OPEN_SUB_ISSUE_LIST";
      case "SUB_ISSUE_DETAIL" -> "OPEN_SUB_ISSUE_DETAIL";
      case "CLOSE_CHATBOT_PANEL" -> "CLOSE_CHATBOT_PANEL";
      case "MINIMIZE_CHATBOT_PANEL" -> "MINIMIZE_CHATBOT_PANEL";
      case "REQUEST_MICROPHONE_PERMISSION" -> "REQUEST_MICROPHONE_PERMISSION";
      case "REQUEST_NOTIFICATION_PERMISSION" -> "REQUEST_NOTIFICATION_PERMISSION";
      case "RESET_GLOBE_VIEW" -> "RESET_GLOBE_VIEW";
      case "CURRENT_TIME_VIEW" -> "CURRENT_TIME_VIEW";
      case "ISSUE_QA" -> "ANSWER_ISSUE_QA";
      case "WEATHER_QA" -> "ANSWER_WEATHER_QA";
      case "GENERAL_QA" -> "ANSWER_GENERAL_QA";
      case ACTION_LOGOUT -> ACTION_LOGOUT;
      case ACTION_CLEAR_CHAT_MESSAGES -> ACTION_CLEAR_CHAT_MESSAGES;
      case ACTION_DISABLE_VOICE_MODE -> ACTION_DISABLE_VOICE_MODE;
      case "CLOSE_MODAL" -> "CLOSE_MODAL_WITH_DIRTY_FORM";
      default -> "UNKNOWN";
    };
  }

  public record ChatbotActionPolicy(
    String actionId,
    String riskLevel,
    boolean confirmationRequired,
    String confirmationMessage
  ) {}
}
