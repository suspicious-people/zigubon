package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record CountryIssueOverviewResponse(
  String countryCode,
  PipelineRunResponse pipelineRun,
  List<IssueOverviewItemResponse> issues
) {}
