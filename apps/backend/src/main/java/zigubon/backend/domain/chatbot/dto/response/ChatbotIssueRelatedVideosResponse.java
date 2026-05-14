package zigubon.backend.domain.chatbot.dto.response;

import java.util.List;

public record ChatbotIssueRelatedVideosResponse(
  String countryCode,
  String issueId,
  String issueTitle,
  String subIssueId,
  String subIssueTitle,
  List<ChatbotRelatedVideoResponse> relatedVideos,
  String source
) {
  public ChatbotIssueRelatedVideosResponse {
    relatedVideos = relatedVideos == null ? List.of() : List.copyOf(relatedVideos);
  }
}
