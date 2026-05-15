package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record IssueDetailEnsureResponse(
  String issueId,
  IssueDetailSummaryResponse summary,
  List<IssueCountryResponse> relatedCountries,
  PersonalizedIssueSummaryResponse personalizedSummary,
  List<IssueDetailSectionResponse> sections
) {}
