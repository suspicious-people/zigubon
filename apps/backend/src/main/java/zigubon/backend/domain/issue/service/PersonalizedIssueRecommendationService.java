package zigubon.backend.domain.issue.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse.PersonalizedIssueRecommendationItemResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse.PersonaSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository.RecommendedIssueRow;
import zigubon.backend.domain.persona.service.PersonaService;

@Service
public class PersonalizedIssueRecommendationService {

  private static final ZoneId RESPONSE_ZONE = ZoneId.of("Asia/Seoul");
  private static final int DEFAULT_LIMIT = 10;
  private static final int MAX_LIMIT = 10;
  private static final BigDecimal MINIMUM_SIMILARITY = BigDecimal.valueOf(0.35);
  private static final BigDecimal SCORE_MAX = BigDecimal.valueOf(100);
  private static final BigDecimal SCORE_MIN = BigDecimal.ZERO;
  private static final String GENERIC_CATEGORY = "일반";

  private final PersonalizedIssueRecommendationRepository repository;
  private final PersonaService personaService;
  private final String issueSummaryPromptVersion;

  public PersonalizedIssueRecommendationService(
    PersonalizedIssueRecommendationRepository repository,
    PersonaService personaService,
    @Value("${app.issue-summary.prompt-version:news-summary-v10}") String issueSummaryPromptVersion
  ) {
    this.repository = repository;
    this.personaService = personaService;
    this.issueSummaryPromptVersion = issueSummaryPromptVersion;
  }

  @Transactional(readOnly = true)
  public PersonalizedIssueRecommendationResponse getRecommendations(
    UUID userId,
    Integer limit,
    String personaId
  ) {
    int normalizedLimit = normalizeLimit(limit);
    OffsetDateTime generatedAt = OffsetDateTime.now(RESPONSE_ZONE);
    UUID resolvedPersonaId = personaService.resolvePersonaId(userId, personaId);
    zigubon.backend.domain.persona.dto.response.PersonaResponse.PersonaSummaryResponse persona =
      personaService.getPersonaSummary(userId, resolvedPersonaId);
    List<RecommendedIssueRow> rows = repository.findPersonalizedRootIssues(
      userId,
      resolvedPersonaId,
      normalizedLimit,
      issueSummaryPromptVersion,
      generatedAt,
      MINIMUM_SIMILARITY
    );

    return new PersonalizedIssueRecommendationResponse(
      generatedAt,
      new PersonaSummaryResponse(
        persona.id(),
        persona.name(),
        persona.perspectiveType(),
        persona.isDefault()
      ),
      rows.stream().map(this::toResponse).toList()
    );
  }

  private PersonalizedIssueRecommendationItemResponse toResponse(
    RecommendedIssueRow row
  ) {
    BigDecimal importanceScore = toScore(row.hotScore());
    BigDecimal relevanceScore = row.similarity() == null
      ? importanceScore
      : toScore(row.similarity().multiply(SCORE_MAX));

    return new PersonalizedIssueRecommendationItemResponse(
      row.issueId().toString(),
      row.pipelineRunId().toString(),
      value(row.issueTitle()),
      value(row.issueSummary()),
      value(row.countryCode()),
      value(row.countryName()),
      value(row.category()),
      buildRecommendationReason(row),
      relevanceScore,
      importanceScore
    );
  }

  private String buildRecommendationReason(RecommendedIssueRow row) {
    List<String> interests = parseLabels(row.interestLabels());
    String category = displayCategory(row.category());
    String title = value(row.issueTitle());
    String summary = value(row.issueSummary());
    String issueText = title + " " + summary;

    String matchedInterest = interests
      .stream()
      .filter(interest -> containsIgnoreCase(issueText, interest))
      .findFirst()
      .orElse("");

    if (!matchedInterest.isBlank() && !category.isBlank()) {
      return "관심사인 %s와 %s 흐름이 함께 연결되는 이슈예요.".formatted(
          matchedInterest,
          category
        );
    }
    if (!matchedInterest.isBlank()) {
      return "관심사인 %s와 연결해서 살펴볼 만한 이슈예요.".formatted(
          matchedInterest
        );
    }
    if (!category.isBlank()) {
      return "%s 흐름에서 주목도가 높은 이슈예요.".formatted(category);
    }
    return "최근 주요 이슈 중 확인해볼 만한 흐름이에요.";
  }

  private String displayCategory(String category) {
    String normalized = value(category);
    return GENERIC_CATEGORY.equals(normalized) ? "" : normalized;
  }

  private List<String> parseLabels(String labels) {
    String normalizedLabels = value(labels);
    if (normalizedLabels.isBlank()) {
      return List.of();
    }
    return java.util.Arrays
      .stream(normalizedLabels.split(","))
      .map(this::value)
      .filter(label -> !label.isBlank())
      .distinct()
      .limit(3)
      .toList();
  }

  private boolean containsIgnoreCase(String text, String keyword) {
    return (
      !value(text).isBlank() &&
      !value(keyword).isBlank() &&
      text.toLowerCase(java.util.Locale.ROOT)
        .contains(keyword.toLowerCase(java.util.Locale.ROOT))
    );
  }

  private int normalizeLimit(Integer limit) {
    if (limit == null) {
      return DEFAULT_LIMIT;
    }
    if (limit < 1) {
      return 1;
    }
    return Math.min(limit, MAX_LIMIT);
  }

  private BigDecimal toScore(BigDecimal value) {
    if (value == null) {
      return SCORE_MIN.setScale(1, RoundingMode.HALF_UP);
    }
    BigDecimal clamped = value.max(SCORE_MIN).min(SCORE_MAX);
    return clamped.setScale(1, RoundingMode.HALF_UP);
  }

  private String value(String value) {
    return value == null ? "" : value.trim();
  }
}
