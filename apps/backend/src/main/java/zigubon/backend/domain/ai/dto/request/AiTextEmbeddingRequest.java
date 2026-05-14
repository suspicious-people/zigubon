package zigubon.backend.domain.ai.dto.request;

public record AiTextEmbeddingRequest(
  String text,
  String embedding_model,
  String embedding_version
) {
  public static final String DEFAULT_EMBEDDING_MODEL =
    "paraphrase-multilingual-MiniLM-L12-v2";
  public static final String DEFAULT_EMBEDDING_VERSION = "user-onboarding-v1";

  public AiTextEmbeddingRequest {
    text = normalize(text);
    embedding_model = normalizeOrDefault(
      embedding_model,
      DEFAULT_EMBEDDING_MODEL
    );
    embedding_version = normalizeOrDefault(
      embedding_version,
      DEFAULT_EMBEDDING_VERSION
    );
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }

  private static String normalizeOrDefault(String value, String defaultValue) {
    String normalized = normalize(value);
    return normalized == null ? defaultValue : normalized;
  }
}
