package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiPersonalizedIssueSummaryResponse(
  String content,
  String prompt_version,
  String model,
  String source,
  List<String> warnings
) {}
