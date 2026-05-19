package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record PersonalizedIssueSummaryResponse(
  String issueId,
  String content,
  String promptVersion,
  boolean cached,
  List<String> highlightKeywords
) {}
