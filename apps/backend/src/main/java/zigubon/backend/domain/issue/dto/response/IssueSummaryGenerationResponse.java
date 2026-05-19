package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record IssueSummaryGenerationResponse(
  String issueId,
  String issueType,
  String summary,
  String background,
  List<String> keywords,
  String status,
  String promptVersion,
  String model,
  String fallbackType,
  int sourceArticleCount,
  int usedArticleCount,
  List<String> warnings
) {
  public IssueSummaryGenerationResponse(
    String issueId,
    String issueType,
    String summary,
    String background,
    String status,
    String promptVersion,
    String model,
    int sourceArticleCount,
    int usedArticleCount,
    List<String> warnings
  ) {
    this(
      issueId,
      issueType,
      summary,
      background,
      List.of(),
      status,
      promptVersion,
      model,
      "NORMAL",
      sourceArticleCount,
      usedArticleCount,
      warnings
    );
  }
}
