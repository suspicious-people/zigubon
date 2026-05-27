package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record IssueOverviewItemResponse(
  String id,
  String title,
  OffsetDateTime firstDetectedAt,
  OffsetDateTime lastDetectedAt,
  IssueSummaryStatusResponse summaryStatus,
  BigDecimal hotScore
) {}
