package zigubon.backend.domain.ai.dto.request;

import java.util.List;

public record AiIssueCountryImpactRequest(
  String issue_title,
  CountryPayload country,
  String role,
  String evidence_type,
  List<ArticlePayload> articles
) {
  public record CountryPayload(String code, String name) {}

  public record ArticlePayload(
    String id,
    String title,
    String source_name,
    String published_at
  ) {}
}
