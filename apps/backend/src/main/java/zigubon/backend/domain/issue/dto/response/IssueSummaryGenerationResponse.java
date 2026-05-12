package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record IssueSummaryGenerationResponse(
  String issueId,
  String issueType,
  String summary,
  String background,
  String status,
  String promptVersion,
  String model,
  int sourceArticleCount,
  int usedArticleCount,
  List<String> warnings
) {}
