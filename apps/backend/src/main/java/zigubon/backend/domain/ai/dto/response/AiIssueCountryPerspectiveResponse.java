package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiIssueCountryPerspectiveResponse(
  String answerText,
  String speechText,
  List<Source> sources,
  String source,
  String query
) {
  public AiIssueCountryPerspectiveResponse {
    sources = sources == null ? List.of() : List.copyOf(sources);
  }

  public static AiIssueCountryPerspectiveResponse empty(String message) {
    return new AiIssueCountryPerspectiveResponse(
      message,
      message,
      List.of(),
      "brave-search-country-perspective-v1",
      null
    );
  }

  public record Source(
    String title,
    String url,
    String sourceName,
    String publishedAt,
    String description
  ) {}
}
