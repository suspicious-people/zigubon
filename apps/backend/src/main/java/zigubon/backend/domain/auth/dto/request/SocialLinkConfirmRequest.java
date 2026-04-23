package zigubon.backend.domain.auth.dto.request;

public record SocialLinkConfirmRequest(
  String sourceUserId,
  String sourceProvider,
  String targetUserId,
  String sourceAccessToken
) {}
