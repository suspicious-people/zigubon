package zigubon.backend.domain.ai.dto.request;

import java.util.List;

public record AiIssueCountryImpactSelectionRequest(
  String issue_title,
  String summary,
  String background,
  CountryPayload representative_country,
  List<ArticlePayload> articles,
  List<CountryPayload> candidate_countries
) {
  public record CountryPayload(String code, String name, String hint) {}

  public record ArticlePayload(
    String id,
    String title,
    String source_name,
    String published_at
  ) {}
}
