package zigubon.backend.domain.issue.dto.response;

public record IssueDetailSectionResponse(
  String section,
  String status,
  String reason
) {}
