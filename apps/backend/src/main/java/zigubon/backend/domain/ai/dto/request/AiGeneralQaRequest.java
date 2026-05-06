package zigubon.backend.domain.ai.dto.request;

public record AiGeneralQaRequest(String question) {
  public AiGeneralQaRequest {
    question = normalize(question);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }
}
