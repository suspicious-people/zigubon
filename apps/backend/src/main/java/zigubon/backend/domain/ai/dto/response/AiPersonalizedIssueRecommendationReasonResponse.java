package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiPersonalizedIssueRecommendationReasonResponse(
  List<RecommendationReason> reasons,
  String prompt_version,
  String model,
  String source,
  List<String> warnings
) {
  public AiPersonalizedIssueRecommendationReasonResponse {
    reasons = reasons == null ? List.of() : List.copyOf(reasons);
    warnings = warnings == null ? List.of() : List.copyOf(warnings);
  }

  public static AiPersonalizedIssueRecommendationReasonResponse empty() {
    return new AiPersonalizedIssueRecommendationReasonResponse(
      List.of(),
      "recommendation-reason-v1",
      null,
      "fallback-empty",
      List.of("empty_response")
    );
  }

  public record RecommendationReason(
    String issue_id,
    String recommendation_reason
  ) {}
}
