package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiNewsSummaryResponse(
  String issue_id,
  String issue_type,
  String summary_ko,
  String background_ko,
  List<String> keywords,
  String prompt_version,
  String model,
  String fallback_type,
  List<String> used_article_ids,
  List<String> warnings
) {
  public AiNewsSummaryResponse(
    String issue_id,
    String issue_type,
    String summary_ko,
    String background_ko,
    String prompt_version,
    String model,
    List<String> used_article_ids,
    List<String> warnings
  ) {
    this(
      issue_id,
      issue_type,
      summary_ko,
      background_ko,
      List.of(),
      prompt_version,
      model,
      "NORMAL",
      used_article_ids,
      warnings
    );
  }
}
