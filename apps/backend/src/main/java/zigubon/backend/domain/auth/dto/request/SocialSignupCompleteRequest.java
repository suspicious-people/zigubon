package zigubon.backend.domain.auth.dto.request;

public record SocialSignupCompleteRequest(
  String linkedProvider,
  SignupOnboardingRequest onboarding
) {}
