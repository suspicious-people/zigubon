package zigubon.backend.domain.chatbot.dto.request;

import java.time.OffsetDateTime;

public record ChatbotIssueQaRequest(
  String countryCode,
  String issueId,
  String subIssueId,
  String question,
  Long pipelineRunId,
  OffsetDateTime asOf
) {
  public ChatbotIssueQaRequest {
    countryCode = normalize(countryCode);
    issueId = normalize(issueId);
    subIssueId = normalize(subIssueId);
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
