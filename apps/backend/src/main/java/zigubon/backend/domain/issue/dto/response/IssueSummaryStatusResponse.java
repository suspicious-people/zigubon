package zigubon.backend.domain.issue.dto.response;

public record IssueSummaryStatusResponse(
  String status,
  String displayMessage,
  String fallbackType,
  String failureReason,
  String failureMessage,
  int sourceArticleCount,
  int usedArticleCount
) {
  public IssueSummaryStatusResponse(
    String status,
    String displayMessage,
    String failureReason,
    String failureMessage,
    int sourceArticleCount,
    int usedArticleCount
  ) {
    this(
      status,
      displayMessage,
      null,
      failureReason,
      failureMessage,
      sourceArticleCount,
      usedArticleCount
    );
  }

  public IssueSummaryStatusResponse(
    String status,
    String failureReason,
    String failureMessage,
    int sourceArticleCount,
    int usedArticleCount
  ) {
    this(
      status,
      defaultDisplayMessage(status),
      null,
      failureReason,
      failureMessage,
      sourceArticleCount,
      usedArticleCount
    );
  }

  private static String defaultDisplayMessage(String status) {
    if (AiContentStatusResponse.PENDING.equals(status)) {
      return "요약 준비 중";
    }
    if (AiContentStatusResponse.PROCESSING.equals(status)) {
      return "요약 준비 중";
    }
    if (AiContentStatusResponse.FAILED.equals(status)) {
      return "가벼운 요약 표시";
    }
    if (AiContentStatusResponse.SKIPPED.equals(status)) {
      return "가벼운 요약 표시";
    }
    return "요약 표시";
  }
}
