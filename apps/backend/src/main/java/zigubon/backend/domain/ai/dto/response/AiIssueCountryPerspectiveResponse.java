package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiIssueCountryPerspectiveResponse(
  String answerText,
  String speechText,
  List<AnswerSection> answerSections,
  List<Source> sources,
  String source,
  String query
) {
  public AiIssueCountryPerspectiveResponse {
    answerSections = answerSections == null ? List.of() : List.copyOf(answerSections);
    sources = sources == null ? List.of() : List.copyOf(sources);
  }

  public AiIssueCountryPerspectiveResponse(
    String answerText,
    String speechText,
    List<Source> sources,
    String source,
    String query
  ) {
    this(answerText, speechText, sectionsFromAnswerText(answerText), sources, source, query);
  }

  public static AiIssueCountryPerspectiveResponse empty(String message) {
    return new AiIssueCountryPerspectiveResponse(
      message,
      message,
      sectionsFromAnswerText(message),
      List.of(),
      "brave-search-country-perspective-v6",
      null
    );
  }

  private static List<AnswerSection> sectionsFromAnswerText(String answerText) {
    if (answerText == null || answerText.isBlank()) {
      return List.of();
    }

    return List.of(new AnswerSection("CONCLUSION", "결론", answerText));
  }

  public record AnswerSection(String kind, String label, String content) {}

  public record Source(
    String title,
    String translatedTitle,
    String url,
    String sourceName,
    String publishedAt,
    String description
  ) {
    public Source(
      String title,
      String url,
      String sourceName,
      String publishedAt,
      String description
    ) {
      this(title, null, url, sourceName, publishedAt, description);
    }
  }
}
