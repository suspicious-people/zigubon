package zigubon.backend.domain.issue.dto.response;

import java.time.OffsetDateTime;

public record ArticleSummaryResponse(
  String id,
  String title,
  String url,
  String sourceName,
  OffsetDateTime publishedAt,
  AiContentStatusResponse titleStatus
) {
  public ArticleSummaryResponse(
    String id,
    String title,
    String url,
    String sourceName,
    OffsetDateTime publishedAt
  ) {
    this(
      id,
      title,
      url,
      sourceName,
      publishedAt,
      AiContentStatusResponse.ready("제목 표시")
    );
  }
}
