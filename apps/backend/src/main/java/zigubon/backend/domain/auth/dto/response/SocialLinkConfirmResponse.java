package zigubon.backend.domain.auth.dto.response;

public record SocialLinkConfirmResponse(
  String userId,
  String userRole,
  String linkedProvider,
  String accessToken
) {}
