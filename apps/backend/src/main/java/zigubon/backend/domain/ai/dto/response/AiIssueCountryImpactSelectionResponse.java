package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiIssueCountryImpactSelectionResponse(
  List<CountryImpactPayload> countries,
  String prompt_version,
  String model,
  String source,
  List<String> warnings
) {
  public record CountryImpactPayload(
    String country_code,
    String country_name,
    String role,
    Double score,
    String evidence_type,
    String description,
    List<String> supporting_article_ids,
    Integer evidence_article_count,
    Integer source_count
  ) {}
}
