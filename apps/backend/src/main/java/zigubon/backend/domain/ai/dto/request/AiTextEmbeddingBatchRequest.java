package zigubon.backend.domain.ai.dto.request;

import java.util.List;

public record AiTextEmbeddingBatchRequest(
  List<String> texts,
  String embedding_model,
  String embedding_version
) {
  public AiTextEmbeddingBatchRequest {
    texts = texts == null
      ? List.of()
      : texts
        .stream()
        .map(AiTextEmbeddingBatchRequest::normalize)
        .filter(value -> value != null && !value.isBlank())
        .distinct()
        .toList();
    embedding_model = normalizeOrDefault(
      embedding_model,
      AiTextEmbeddingRequest.DEFAULT_EMBEDDING_MODEL
    );
    embedding_version = normalizeOrDefault(
      embedding_version,
      AiTextEmbeddingRequest.DEFAULT_EMBEDDING_VERSION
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
