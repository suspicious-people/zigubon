package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record PersonalizedIssueRecommendationResponse(
  OffsetDateTime generatedAt,
  List<PersonalizedIssueRecommendationItemResponse> issues
) {
  public record PersonalizedIssueRecommendationItemResponse(
    String issueId,
    String pipelineRunId,
    String issueTitle,
    String issueSummary,
    String countryCode,
    String countryName,
    String category,
    String recommendationReason,
    BigDecimal relevanceScore,
    BigDecimal importanceScore
  ) {}
}
