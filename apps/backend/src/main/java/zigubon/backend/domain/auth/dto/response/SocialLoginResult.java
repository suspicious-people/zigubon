package zigubon.backend.domain.auth.dto.response;

public record SocialLoginResult(
  String provider,
  String userId,
  String userRole,
  boolean isNewUser,
  String providerUserId,
  String providerEmail,
  String providerNickname
) {}
