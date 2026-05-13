package zigubon.backend.domain.chatbot.dto.response;

public record ChatbotRelatedVideoResponse(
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
