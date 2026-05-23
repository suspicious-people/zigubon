package zigubon.backend.domain.ai.dto.request;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record AiPersonalizedIssueSummaryRequest(
  IssuePayload issue,
  UserProfilePayload user_profile,
  PersonaPayload persona,
  List<EvidenceArticlePayload> evidence_articles,
  GenerationPayload generation
) {
  public AiPersonalizedIssueSummaryRequest(
    IssuePayload issue,
    UserProfilePayload user_profile,
    GenerationPayload generation
  ) {
    this(issue, user_profile, null, List.of(), generation);
  }

  public AiPersonalizedIssueSummaryRequest {
    evidence_articles = evidence_articles == null
      ? List.of()
      : List.copyOf(evidence_articles);
    generation =
      generation == null
        ? new GenerationPayload("ko", "personalized-impact-rag-v1", 320)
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

  public record PersonaPayload(
    String persona_id,
    String name,
    String perspective_type,
    String explanation_level,
    UserProfilePayload person_profile,
    CompanyProfilePayload company_profile
  ) {
    public PersonaPayload {
      persona_id = normalize(persona_id);
      name = normalize(name);
      perspective_type = normalizeOrDefault(perspective_type, "PERSON");
      explanation_level = normalizeOrDefault(explanation_level, "GENERAL");
    }
  }

  public record EvidenceArticlePayload(
    String id,
    String title,
    String content,
    String url,
    String source_name,
    OffsetDateTime published_at,
    String language,
    String category,
    BigDecimal cluster_score,
    BigDecimal persona_similarity
  ) {
    public EvidenceArticlePayload {
      id = normalize(id);
      title = normalize(title);
      content = normalizeOrDefault(content, "");
      url = normalize(url);
      source_name = normalize(source_name);
      language = normalize(language);
      category = normalize(category);
    }
  }

  public record CompanyProfilePayload(
    String company_context,
    CompanyKeywordsPayload keywords
  ) {
    public CompanyProfilePayload {
      company_context = normalize(company_context);
      keywords = keywords == null ? CompanyKeywordsPayload.empty() : keywords;
    }
  }

  public record CompanyKeywordsPayload(
    List<SelectedOptionPayload> industries,
    List<SelectedOptionPayload> business_models,
    List<SelectedOptionPayload> customers,
    List<SelectedOptionPayload> sensitive_issues,
    List<SelectedOptionPayload> risks,
    List<SelectedOptionPayload> opportunities
  ) {
    public CompanyKeywordsPayload {
      industries = copyOrEmpty(industries);
      business_models = copyOrEmpty(business_models);
      customers = copyOrEmpty(customers);
      sensitive_issues = copyOrEmpty(sensitive_issues);
      risks = copyOrEmpty(risks);
      opportunities = copyOrEmpty(opportunities);
    }

    public static CompanyKeywordsPayload empty() {
      return new CompanyKeywordsPayload(
        List.of(),
        List.of(),
        List.of(),
        List.of(),
        List.of(),
        List.of()
      );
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
        "personalized-impact-rag-v1"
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
