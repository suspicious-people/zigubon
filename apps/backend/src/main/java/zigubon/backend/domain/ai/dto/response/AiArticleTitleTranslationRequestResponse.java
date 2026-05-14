package zigubon.backend.domain.ai.dto.response;

public record AiArticleTitleTranslationRequestResponse(
  String article_id,
  String previous_status,
  String next_status,
  boolean job_created,
  boolean duplicate_prevented,
  boolean retryable
) {}
