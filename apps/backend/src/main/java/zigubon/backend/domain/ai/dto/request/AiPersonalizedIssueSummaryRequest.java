package zigubon.backend.domain.ai.dto.request;

import java.util.List;

public record AiPersonalizedIssueSummaryRequest(
  IssuePayload issue,
  UserProfilePayload user_profile,
  GenerationPayload generation
) {
  public AiPersonalizedIssueSummaryRequest {
    generation =
      generation == null
        ? new GenerationPayload("ko", "personalized-impact-v2", 320)
        : generation;
  }

  public record IssuePayload(
    String issue_id,
    String issue_type,
    String title_ko,
    String summary_ko,
    String background_ko
  ) {
    public IssuePayload {
      issue_id = normalize(issue_id);
      issue_type = normalizeOrDefault(issue_type, "ROOT");
      title_ko = normalize(title_ko);
      summary_ko = normalizeOrDefault(summary_ko, "");
      background_ko = normalizeOrDefault(background_ko, "");
    }
  }

  public record UserProfilePayload(
    SelectedOptionPayload career_status,
    String explanation_level,
    List<SelectedOptionPayload> roles,
    List<SelectedOptionPayload> industries,
    List<SelectedOptionPayload> interest_topics,
    List<SelectedOptionPayload> asset_topics
  ) {
    public UserProfilePayload {
      explanation_level = normalizeOrDefault(explanation_level, "GENERAL");
      roles = copyOrEmpty(roles);
      industries = copyOrEmpty(industries);
      interest_topics = copyOrEmpty(interest_topics);
      asset_topics = copyOrEmpty(asset_topics);
    }
  }

  public record SelectedOptionPayload(String code, String label) {
    public SelectedOptionPayload {
      code = normalize(code);
      label = normalize(label);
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
        "personalized-impact-v2"
      );
      max_chars = max_chars == null ? 320 : max_chars;
    }
  }

  private static List<SelectedOptionPayload> copyOrEmpty(
    List<SelectedOptionPayload> values
  ) {
    return values == null ? List.of() : List.copyOf(values);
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
