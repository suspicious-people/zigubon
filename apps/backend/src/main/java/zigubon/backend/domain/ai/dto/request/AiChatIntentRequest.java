package zigubon.backend.domain.ai.dto.request;

public record AiChatIntentRequest(String message, AiChatIntentContext context) {
  public AiChatIntentRequest {
    message = message == null ? "" : message.trim();
  }

  public AiChatIntentContext normalizedContext() {
    return context == null ? new AiChatIntentContext(null, null, null) : context;
  }

  public record AiChatIntentContext(
    String previous_intent,
    String previous_weather_location_name,
    String active_country_id
  ) {
    public AiChatIntentContext {
      previous_intent = normalize(previous_intent);
      previous_weather_location_name = normalize(previous_weather_location_name);
      active_country_id = normalize(active_country_id);
    }

    private static String normalize(String value) {
      if (value == null) {
        return null;
      }

      String normalized = value.trim();
      return normalized.isBlank() ? null : normalized;
    }
  }
}
