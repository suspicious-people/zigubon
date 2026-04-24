package zigubon.backend.domain.auth.dto.response;

public record UserSummaryResponse(
  String userId,
  String userRole,
  String providerEmail,
  String providerNickname
) {}
