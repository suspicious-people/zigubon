package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record CountryIssueFeedResponse(
  String countryCode,
  PipelineRunResponse pipelineRun,
  List<IssueFeedItemResponse> issues
) {}
