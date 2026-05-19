package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record IssueDetailSummaryResponse(
  String issueId,
  String issueType,
  String summary,
  String background,
  List<String> keywords,
  String status,
  String promptVersion,
  String model,
  String fallbackType,
  int sourceArticleCount,
  int usedArticleCount
) {}
