package zigubon.backend.domain.chatbot.dto.response;

import java.util.List;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;

public record ChatbotIssueQaResponse(
  String countryCode,
  String issueId,
  String issueTitle,
  String subIssueId,
  String subIssueTitle,
  String answer,
  List<AnswerSection> answerSections,
  List<ArticleSummaryResponse> sources,
  List<ChatbotRelatedVideoResponse> relatedVideos,
  String source
) {
  public ChatbotIssueQaResponse {
    answerSections =
      answerSections == null ? List.of() : List.copyOf(answerSections);
    sources = sources == null ? List.of() : List.copyOf(sources);
    relatedVideos = relatedVideos == null ? List.of() : List.copyOf(relatedVideos);
  }

  public ChatbotIssueQaResponse(
    String countryCode,
    String issueId,
    String issueTitle,
    String subIssueId,
    String subIssueTitle,
    String answer,
    List<ArticleSummaryResponse> sources,
    List<ChatbotRelatedVideoResponse> relatedVideos,
    String source
  ) {
    this(
      countryCode,
      issueId,
      issueTitle,
      subIssueId,
      subIssueTitle,
      answer,
      sectionsFromAnswer(answer),
      sources,
      relatedVideos,
      source
    );
  }

  private static List<AnswerSection> sectionsFromAnswer(String answer) {
    if (answer == null || answer.isBlank()) {
      return List.of();
    }

    return List.of(new AnswerSection("CONCLUSION", "결론", answer));
  }

  public record AnswerSection(String kind, String label, String content) {}
}
