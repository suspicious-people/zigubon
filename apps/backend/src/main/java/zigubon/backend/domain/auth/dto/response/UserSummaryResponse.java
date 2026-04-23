package zigubon.backend.domain.auth.dto.response;

public record UserSummaryResponse(
  String userId,
  String userRole,
  String ageGroup,
  String careerStatus
) {}
