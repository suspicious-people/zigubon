package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiChatIntentResponse(
  List<AiChatIntentAction> actions,
  double confidence,
  boolean fallback_recommended,
  String source
) {
  public record AiChatIntentAction(
    String intent,
    String raw_segment,
    AiChatIntentActionParams params
  ) {}

  public record AiChatIntentActionParams(
    String location_name,
    String date_text,
    String relevance_scope,
    String ranking_scope,
    String ranking_period,
    String country_id,
    String issue_id,
    Integer issue_number,
    String sub_issue_id,
    Integer sub_issue_number
  ) {}
}
