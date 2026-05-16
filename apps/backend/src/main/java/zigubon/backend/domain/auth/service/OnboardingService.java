package zigubon.backend.domain.auth.service;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.persona.service.PersonaService;
import zigubon.backend.domain.persona.service.PersonaService.PersonaEmbeddingBackfillResult;

@Service
public class OnboardingService {

  private final PersonaService personaService;

  public OnboardingService(PersonaService personaService) {
    this.personaService = personaService;
  }

  @Transactional
  public void saveSignupOnboarding(
    UUID userId,
    SignupOnboardingRequest onboarding
  ) {
    personaService.saveDefaultPersonOnboarding(userId, onboarding);
  }

  @Transactional(readOnly = true)
  public OnboardingResponse getUserOnboarding(UUID userId) {
    return personaService.getDefaultPersonOnboarding(userId);
  }

  public OnboardingEmbeddingBackfillResult backfillOnboardingEmbeddings(
    Integer limit
  ) {
    PersonaEmbeddingBackfillResult result = personaService.backfillPersonaEmbeddings(
      limit
    );
    return new OnboardingEmbeddingBackfillResult(
      result.targetCount(),
      result.createdOrUpdatedCount(),
      result.skippedCount(),
      result.failedCount()
    );
  }

  public record OnboardingEmbeddingBackfillResult(
    int targetCount,
    int createdOrUpdatedCount,
    int skippedCount,
    int failedCount
  ) {}
}
