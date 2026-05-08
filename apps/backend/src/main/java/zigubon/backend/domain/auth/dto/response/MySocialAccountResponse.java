package zigubon.backend.domain.auth.dto.response;

public record MySocialAccountResponse(
  String provider,
  boolean linked,
  String providerNickname
) {}
