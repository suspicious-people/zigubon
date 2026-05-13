package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiIssueRelatedVideosResponse(
  List<Video> videos,
  String source,
  String query
) {
  public AiIssueRelatedVideosResponse {
    videos = videos == null ? List.of() : List.copyOf(videos);
  }

  public static AiIssueRelatedVideosResponse empty() {
    return new AiIssueRelatedVideosResponse(List.of(), "youtube-llm-filter-v1", null);
  }

  public record Video(
    String videoId,
    String title,
    String channelTitle,
    String description,
    String publishedAt,
    String thumbnailUrl,
    String url,
    String embedUrl,
    double relevanceScore,
    String reason
  ) {}
}
