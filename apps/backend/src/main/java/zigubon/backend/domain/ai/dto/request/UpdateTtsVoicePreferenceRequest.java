package zigubon.backend.domain.ai.dto.request;

public record UpdateTtsVoicePreferenceRequest(String voiceKey) {
  public UpdateTtsVoicePreferenceRequest {
    voiceKey = normalize(voiceKey);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }
}
