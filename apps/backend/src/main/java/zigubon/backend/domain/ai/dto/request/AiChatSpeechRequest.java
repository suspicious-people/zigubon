package zigubon.backend.domain.ai.dto.request;

public record AiChatSpeechRequest(
  String input,
  String voice,
  String instructions
) {
  public AiChatSpeechRequest {
    input = input == null ? "" : input.trim();
    voice = normalize(voice);
    instructions = normalize(instructions);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }
}
