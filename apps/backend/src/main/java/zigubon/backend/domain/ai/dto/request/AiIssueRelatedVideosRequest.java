package zigubon.backend.domain.ai.dto.request;

import java.time.OffsetDateTime;
import java.util.List;

public record AiIssueRelatedVideosRequest(
  String countryCode,
  String issueId,
  String issueTitle,
  String issueSummary,
  String issueBackground,
  String question,
  List<Source> sources
) {
  public AiIssueRelatedVideosRequest {
    sources = sources == null ? List.of() : List.copyOf(sources);
  }

  public record Source(
    String title,
    String url,
    String sourceName,
    OffsetDateTime publishedAt
  ) {}
}
