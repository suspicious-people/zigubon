package zigubon.backend.domain.issue.dto.response;

import java.time.OffsetDateTime;

public record ArticleSummaryResponse(
  String id,
  String title,
  String url,
  String sourceName,
  OffsetDateTime publishedAt
) {}
