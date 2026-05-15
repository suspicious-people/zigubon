package zigubon.backend.domain.chatbot.dto.request;

import java.time.OffsetDateTime;

public record ChatbotIssueQaRequest(
  String countryCode,
  String issueId,
  String issueTitle,
  String subIssueId,
  String subIssueTitle,
  String targetCountryCode,
  String targetCountryName,
  String question,
  Long pipelineRunId,
  OffsetDateTime asOf
) {
  public ChatbotIssueQaRequest(
    String countryCode,
    String issueId,
    String issueTitle,
    String subIssueId,
    String subIssueTitle,
    String question,
    Long pipelineRunId,
    OffsetDateTime asOf
  ) {
    this(
      countryCode,
      issueId,
      issueTitle,
      subIssueId,
      subIssueTitle,
      null,
      null,
      question,
      pipelineRunId,
      asOf
    );
  }

  public ChatbotIssueQaRequest {
    countryCode = normalize(countryCode);
    issueId = normalize(issueId);
    issueTitle = normalize(issueTitle);
    subIssueId = normalize(subIssueId);
    subIssueTitle = normalize(subIssueTitle);
    targetCountryCode = normalize(targetCountryCode);
    targetCountryName = normalize(targetCountryName);
    question = normalize(question);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }
}
