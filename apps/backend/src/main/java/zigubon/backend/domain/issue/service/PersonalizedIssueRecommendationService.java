package zigubon.backend.domain.issue.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse.PersonalizedIssueRecommendationItemResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse.PersonaSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository.RecommendedIssueRow;
import zigubon.backend.domain.persona.service.PersonaService;

@Slf4j
@Service
public class PersonalizedIssueRecommendationService {

  private static final ZoneId RESPONSE_ZONE = ZoneId.of("Asia/Seoul");
  private static final int DEFAULT_LIMIT = 10;
  private static final int MAX_LIMIT = 10;
  private static final BigDecimal MINIMUM_SIMILARITY = BigDecimal.valueOf(0.35);
  private static final BigDecimal FALLBACK_SIMILARITY = BigDecimal.valueOf(-1);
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

  @Transactional
  public PersonalizedIssueRecommendationResponse getRecommendations(
    UUID userId,
    Integer limit,
    String personaId
  ) {
    int normalizedLimit = normalizeLimit(limit);
    OffsetDateTime generatedAt = OffsetDateTime.now(RESPONSE_ZONE);
    UUID resolvedPersonaId = personaService.resolvePersonaId(userId, personaId);
    boolean embeddingReady = personaService.ensurePersonaEmbedding(
      userId,
      resolvedPersonaId
    );
    zigubon.backend.domain.persona.dto.response.PersonaResponse.PersonaSummaryResponse persona =
      personaService.getPersonaSummary(userId, resolvedPersonaId);
    PersonalizedIssueRecommendationRepository.RecommendationDiagnostics diagnostics =
      repository.findRecommendationDiagnostics(
        userId,
        resolvedPersonaId,
        generatedAt
      );
    log.info(
      "[personalized-recommendation] diagnostics userId={} personaId={} personaType={} embeddingReady={} personaEmbeddingPresent={} personaEmbeddingDimension={} recentRunCount={} recentRootCount={} recentRootEmbeddingCount={} fallbackRootCount={} fallbackRootEmbeddingCount={} limit={} minSimilarity={}",
      userId,
      resolvedPersonaId,
      persona.perspectiveType(),
      embeddingReady,
      diagnostics.personaEmbeddingPresent(),
      diagnostics.personaEmbeddingDimension(),
      diagnostics.recentRunCount(),
      diagnostics.recentRootCount(),
      diagnostics.recentRootEmbeddingCount(),
      diagnostics.fallbackRootCount(),
      diagnostics.fallbackRootEmbeddingCount(),
      normalizedLimit,
      MINIMUM_SIMILARITY
    );
    List<RecommendedIssueRow> rows = repository.findPersonalizedRootIssues(
      userId,
      resolvedPersonaId,
      normalizedLimit,
      issueSummaryPromptVersion,
      generatedAt,
      MINIMUM_SIMILARITY
    );
    log.info(
      "[personalized-recommendation] primary_result userId={} personaId={} rows={} minSimilarity={}",
      userId,
      resolvedPersonaId,
      rows.size(),
      MINIMUM_SIMILARITY
    );
    if (rows.isEmpty()) {
      rows =
        repository.findPersonalizedRootIssues(
          userId,
          resolvedPersonaId,
          normalizedLimit,
          issueSummaryPromptVersion,
          generatedAt,
          FALLBACK_SIMILARITY
        );
      log.info(
        "[personalized-recommendation] fallback_result userId={} personaId={} rows={} minSimilarity={}",
        userId,
        resolvedPersonaId,
        rows.size(),
        FALLBACK_SIMILARITY
      );
    }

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
    BigDecimal relevanceScore = toRelevanceScore(row, importanceScore);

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

  private BigDecimal toRelevanceScore(
    RecommendedIssueRow row,
    BigDecimal fallbackScore
  ) {
    if (row.recommendationScore() != null) {
      return toScore(row.recommendationScore());
    }
    if (row.similarity() != null) {
      return toScore(row.similarity().multiply(SCORE_MAX));
    }
    return fallbackScore;
  }

  private String buildRecommendationReason(RecommendedIssueRow row) {
    if ("COMPANY".equalsIgnoreCase(value(row.perspectiveType()))) {
      return buildCompanyRecommendationReason(row);
    }

    return buildPersonRecommendationReason(row);
  }

  private String buildPersonRecommendationReason(RecommendedIssueRow row) {
    String matchedLabel = value(row.personalMatchLabel());
    String matchGroup = displayPersonalMatchGroup(row.personalMatchGroup());
    String category = displayCategory(row.category());

    if (!matchedLabel.isBlank() && !category.isBlank()) {
      return "%s %s와 %s 흐름이 함께 연결되는 이슈예요.".formatted(
          matchGroup,
          matchedLabel,
          category
        );
    }
    if (!matchedLabel.isBlank()) {
      return "%s %s와 연결해서 살펴볼 만한 이슈예요.".formatted(
          matchGroup,
          matchedLabel
        );
    }
    if (!category.isBlank()) {
      return "%s 흐름에서 주목도가 높은 이슈예요.".formatted(category);
    }
    return "최근 주요 이슈 중 확인해볼 만한 흐름이에요.";
  }

  private String buildCompanyRecommendationReason(RecommendedIssueRow row) {
    String matchedLabel = value(row.companyMatchLabel());
    String matchGroup = displayCompanyMatchGroup(row.companyMatchGroup());
    String category = displayCategory(row.category());

    if (!matchedLabel.isBlank() && !category.isBlank()) {
      return "회사 %s인 %s와 %s 흐름이 함께 연결된 이슈입니다.".formatted(
          matchGroup,
          matchedLabel,
          category
        );
    }
    if (!matchedLabel.isBlank()) {
      return "회사 %s인 %s와 연결해서 살펴볼 만한 이슈입니다.".formatted(
          matchGroup,
          matchedLabel
        );
    }
    if (!category.isBlank()) {
      return "회사 관점에서 %s 흐름의 리스크와 기회를 점검해볼 만한 이슈입니다.".formatted(
          category
        );
    }
    return "회사 관점에서 시장 변화와 리스크를 함께 확인해볼 만한 이슈입니다.";
  }

  private String displayPersonalMatchGroup(String matchGroup) {
    return switch (value(matchGroup)) {
      case "ROLE" -> "역할 관심사인";
      case "INDUSTRY" -> "관심 산업인";
      case "ASSET" -> "자산 관심사인";
      case "INTEREST" -> "관심 이슈인";
      default -> "관심사인";
    };
  }

  private String displayCompanyMatchGroup(String matchGroup) {
    return switch (value(matchGroup)) {
      case "INDUSTRY" -> "산업 키워드";
      case "BUSINESS_MODEL" -> "사업 모델";
      case "CUSTOMER" -> "고객군";
      case "SENSITIVE_ISSUE" -> "민감 이슈";
      case "RISK" -> "리스크 키워드";
      case "OPPORTUNITY" -> "기회 키워드";
      default -> "키워드";
    };
  }

  private String displayCategory(String category) {
    String normalized = value(category);
    return GENERIC_CATEGORY.equals(normalized) ? "" : normalized;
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
