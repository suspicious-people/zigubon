package zigubon.backend.domain.issue.dto.response;

public record PersonalizedIssueSummaryResponse(
  String issueId,
  String content,
  String promptVersion,
  boolean cached
) {}
