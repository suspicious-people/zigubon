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
  List<ArticleSummaryResponse> sources,
  List<ChatbotRelatedVideoResponse> relatedVideos,
  String source
) {
  public ChatbotIssueQaResponse {
    sources = sources == null ? List.of() : List.copyOf(sources);
    relatedVideos = relatedVideos == null ? List.of() : List.copyOf(relatedVideos);
  }
}
