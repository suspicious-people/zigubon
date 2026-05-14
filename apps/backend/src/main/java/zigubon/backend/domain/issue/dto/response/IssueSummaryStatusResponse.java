package zigubon.backend.domain.issue.dto.response;

public record IssueSummaryStatusResponse(
  String status,
  String failureReason,
  String failureMessage,
  int sourceArticleCount,
  int usedArticleCount
) {}
