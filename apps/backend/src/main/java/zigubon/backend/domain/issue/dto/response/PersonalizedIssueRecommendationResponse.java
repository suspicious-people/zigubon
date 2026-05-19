package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record PersonalizedIssueRecommendationResponse(
  OffsetDateTime generatedAt,
  PersonaSummaryResponse persona,
  List<PersonalizedIssueRecommendationItemResponse> issues
) {
  public record PersonaSummaryResponse(
    String id,
    String name,
    String perspectiveType,
    boolean isDefault
  ) {}

  public record PersonalizedIssueRecommendationItemResponse(
    String issueId,
    String pipelineRunId,
    String issueTitle,
    String issueSummary,
    String countryCode,
    String countryName,
    String category,
    boolean isCurrent,
    OffsetDateTime observedAt,
    String recommendationReason,
    BigDecimal relevanceScore,
    BigDecimal importanceScore
  ) {}
}
