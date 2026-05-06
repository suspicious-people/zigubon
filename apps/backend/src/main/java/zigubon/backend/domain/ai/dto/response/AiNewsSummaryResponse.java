package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiNewsSummaryResponse(
  String issue_id,
  String issue_type,
  String summary_ko,
  String background_ko,
  String prompt_version,
  String model,
  List<String> used_article_ids,
  List<String> warnings
) {}
