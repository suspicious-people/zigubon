package zigubon.backend.domain.ai.dto.request;

import java.time.OffsetDateTime;
import java.util.List;

public record AiIssueCountryPerspectiveRequest(
  String countryCode,
  String issueId,
  String issueTitle,
  String issueSummary,
  String issueBackground,
  Country targetCountry,
  String question,
  List<Source> sources
) {
  public AiIssueCountryPerspectiveRequest {
    sources = sources == null ? List.of() : List.copyOf(sources);
  }

  public record Country(String code, String name) {}

  public record Source(
    String title,
    String url,
    String sourceName,
    OffsetDateTime publishedAt
  ) {}
}
