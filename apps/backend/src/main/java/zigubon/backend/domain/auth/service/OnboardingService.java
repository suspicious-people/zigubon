package zigubon.backend.domain.auth.service;

import java.util.UUID;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.persona.service.PersonaService;
import zigubon.backend.domain.persona.service.PersonaService.PersonaEmbeddingBackfillResult;

@Service
public class OnboardingService {

  private static final String PERSON = "PERSON";
  private static final String COMPANY = "COMPANY";

  private final PersonaService personaService;

  public OnboardingService(PersonaService personaService) {
    this.personaService = personaService;
  }

  @Transactional
  public void saveSignupOnboarding(
    UUID userId,
    SignupOnboardingRequest onboarding
  ) {
    String perspectiveType = resolvePerspectiveType(onboarding);
    if (COMPANY.equals(perspectiveType)) {
      personaService.saveDefaultCompanyOnboarding(userId, onboarding);
      return;
    }
    personaService.saveDefaultPersonOnboarding(userId, onboarding);
  }

  @Transactional(readOnly = true)
  public OnboardingResponse getUserOnboarding(UUID userId) {
    return personaService.getDefaultOnboarding(userId);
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

  private String resolvePerspectiveType(SignupOnboardingRequest onboarding) {
    if (onboarding == null || onboarding.perspectiveType() == null) {
      return PERSON;
    }
    String normalized = onboarding.perspectiveType().trim();
    if (normalized.isBlank()) {
      return PERSON;
    }
    normalized = normalized.toUpperCase(Locale.ROOT);
    if (PERSON.equals(normalized) || COMPANY.equals(normalized)) {
      return normalized;
    }
    throw new ResponseStatusException(
      HttpStatus.BAD_REQUEST,
      "지원하지 않는 페르소나 유형입니다."
    );
  }

  public record OnboardingEmbeddingBackfillResult(
    int targetCount,
    int createdOrUpdatedCount,
    int skippedCount,
    int failedCount
  ) {}
}
