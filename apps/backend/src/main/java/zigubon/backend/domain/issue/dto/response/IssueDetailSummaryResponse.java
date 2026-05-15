package zigubon.backend.domain.issue.dto.response;

public record IssueDetailSummaryResponse(
  String issueId,
  String issueType,
  String summary,
  String background,
  String status,
  String promptVersion,
  String model,
  String fallbackType,
  int sourceArticleCount,
  int usedArticleCount
) {}
