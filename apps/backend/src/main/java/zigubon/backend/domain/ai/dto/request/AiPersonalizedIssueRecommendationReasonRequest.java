package zigubon.backend.domain.ai.dto.request;

import java.math.BigDecimal;
import java.util.List;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.PersonaPayload;

public record AiPersonalizedIssueRecommendationReasonRequest(
  PersonaPayload persona,
  List<IssuePayload> issues,
  GenerationPayload generation
) {
  public AiPersonalizedIssueRecommendationReasonRequest {
    issues = issues == null ? List.of() : List.copyOf(issues);
    generation =
      generation == null
        ? new GenerationPayload("ko", "recommendation-reason-v1", 150)
        : generation;
  }

  public record IssuePayload(
    String issue_id,
    String title_ko,
    String summary_ko,
    String country_name,
    String category,
    String matched_label,
    String matched_group,
    BigDecimal relevance_score,
    BigDecimal importance_score
  ) {
    public IssuePayload {
      issue_id = normalize(issue_id);
      title_ko = normalize(title_ko);
      summary_ko = normalizeOrDefault(summary_ko, "");
      country_name = normalizeOrDefault(country_name, "");
      category = normalizeOrDefault(category, "");
      matched_label = normalizeOrDefault(matched_label, "");
      matched_group = normalizeOrDefault(matched_group, "");
    }
  }

  public record GenerationPayload(
    String language,
    String prompt_version,
    Integer max_chars
  ) {
    public GenerationPayload {
      language = normalizeOrDefault(language, "ko");
      prompt_version = normalizeOrDefault(
        prompt_version,
        "recommendation-reason-v1"
      );
      max_chars = max_chars == null ? 150 : max_chars;
    }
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
