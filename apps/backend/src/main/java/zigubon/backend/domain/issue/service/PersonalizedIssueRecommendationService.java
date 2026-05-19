package zigubon.backend.domain.issue.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueRecommendationReasonRequest;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueRecommendationReasonRequest.GenerationPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueRecommendationReasonRequest.IssuePayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.CompanyKeywordsPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.CompanyProfilePayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.PersonaPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.SelectedOptionPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.UserProfilePayload;
import zigubon.backend.domain.ai.dto.response.AiPersonalizedIssueRecommendationReasonResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse.PersonalizedIssueRecommendationItemResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse.PersonaSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationCacheRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationReasonCacheRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationReasonCacheRepository.RecommendationReasonCacheKey;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationReasonCacheRepository.RecommendationReasonCacheWrite;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository.RecommendedIssueRow;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;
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
  private static final String RECOMMENDATION_REASON_PROMPT_VERSION =
    "recommendation-reason-v1";
  private static final String RECOMMENDATION_ALGORITHM_VERSION =
    "personalized-recommendation-v1";
  private static final int MAX_RECOMMENDATION_REASON_CHARS = 150;
  private static final String PERSON = "PERSON";
  private static final String COMPANY = "COMPANY";
  private static final Map<String, String> CAREER_STATUS_LABELS = Map.ofEntries(
    Map.entry("STUDENT", "학생"),
    Map.entry("JOB_SEEKER", "취업준비생"),
    Map.entry("EMPLOYED", "직장인"),
    Map.entry("FREELANCER", "프리랜서"),
    Map.entry("SELF_EMPLOYED", "자영업자"),
    Map.entry("STARTUP_PREPARING", "창업 준비 중"),
    Map.entry("STARTUP_EMPLOYEE", "스타트업 종사자"),
    Map.entry("UNEMPLOYED", "무직"),
    Map.entry("ON_LEAVE", "휴직 중"),
    Map.entry("CAREER_TRANSITION", "이직/커리어 전환 준비 중"),
    Map.entry("CAREGIVING_HOMEMAKER", "전업/돌봄"),
    Map.entry("RETIRED", "은퇴"),
    Map.entry("OTHER", "기타")
  );

  private final PersonalizedIssueRecommendationRepository repository;
  private final PersonalizedIssueRecommendationCacheRepository recommendationCacheRepository;
  private final PersonalizedIssueRecommendationReasonCacheRepository reasonCacheRepository;
  private final PersonaService personaService;
  private final AiGatewayService aiGatewayService;
  private final String issueSummaryPromptVersion;

  public PersonalizedIssueRecommendationService(
    PersonalizedIssueRecommendationRepository repository,
    PersonalizedIssueRecommendationCacheRepository recommendationCacheRepository,
    PersonalizedIssueRecommendationReasonCacheRepository reasonCacheRepository,
    PersonaService personaService,
    AiGatewayService aiGatewayService,
    @Value("${app.issue-summary.prompt-version:news-summary-v11}") String issueSummaryPromptVersion
  ) {
    this.repository = repository;
    this.recommendationCacheRepository = recommendationCacheRepository;
    this.reasonCacheRepository = reasonCacheRepository;
    this.personaService = personaService;
    this.aiGatewayService = aiGatewayService;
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
    PersonaResponse persona = personaService.getPersona(userId, resolvedPersonaId);
    String personaSnapshotHash = personaService.buildPersonaSnapshotHash(
      userId,
      resolvedPersonaId
    );
    Optional<Long> latestPipelineRunId = repository.findLatestRecommendationPipelineRunId(
      generatedAt
    );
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

    List<RecommendedIssueRow> rows = latestPipelineRunId
      .flatMap(pipelineRunId ->
        recommendationCacheRepository.findCachedRows(
          resolvedPersonaId,
          personaSnapshotHash,
          pipelineRunId,
          RECOMMENDATION_ALGORITHM_VERSION,
          issueSummaryPromptVersion,
          normalizedLimit
        )
      )
      .orElseGet(() -> {
        List<RecommendedIssueRow> generatedRows = repository.findPersonalizedRootIssues(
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
          generatedRows.size(),
          MINIMUM_SIMILARITY
        );
        if (generatedRows.isEmpty()) {
          generatedRows =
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
            generatedRows.size(),
            FALLBACK_SIMILARITY
          );
        }
        if (latestPipelineRunId.isPresent()) {
          recommendationCacheRepository.upsertRecommendationRun(
            userId,
            resolvedPersonaId,
            personaSnapshotHash,
            latestPipelineRunId.get(),
            RECOMMENDATION_ALGORITHM_VERSION,
            issueSummaryPromptVersion,
            normalizedLimit,
            generatedAt,
            generatedRows
          );
        }
        return generatedRows;
      });

    if (latestPipelineRunId.isPresent()) {
      log.info(
        "[personalized-recommendation] cache_context userId={} personaId={} latestPipelineRunId={} rows={}",
        userId,
        resolvedPersonaId,
        latestPipelineRunId.get(),
        rows.size()
      );
    }

    Map<String, String> recommendationReasons = generateRecommendationReasons(
      rows,
      persona,
      userId
    );

    return new PersonalizedIssueRecommendationResponse(
      generatedAt,
      new PersonaSummaryResponse(
        persona.id(),
        persona.name(),
        persona.perspectiveType(),
        persona.isDefault()
      ),
      rows
        .stream()
        .map(row ->
          toResponse(
            row,
            recommendationReasons.get(row.issueId().toString()),
            latestPipelineRunId
          )
        )
        .toList()
    );
  }

  private PersonalizedIssueRecommendationItemResponse toResponse(
    RecommendedIssueRow row,
    String recommendationReason,
    Optional<Long> latestPipelineRunId
  ) {
    BigDecimal importanceScore = toScore(row.hotScore());
    BigDecimal relevanceScore = toRelevanceScore(row, importanceScore);
    boolean isCurrent = latestPipelineRunId
      .map(pipelineRunId -> pipelineRunId == row.pipelineRunId())
      .orElse(false);

    return new PersonalizedIssueRecommendationItemResponse(
      row.issueId().toString(),
      row.pipelineRunId().toString(),
      value(row.issueTitle()),
      value(row.issueSummary()),
      value(row.countryCode()),
      value(row.countryName()),
      value(row.category()),
      isCurrent,
      row.pipelineRunAt(),
      value(recommendationReason).isBlank()
        ? buildRecommendationReason(row)
        : value(recommendationReason),
      relevanceScore,
      importanceScore
    );
  }

  private Map<String, String> generateRecommendationReasons(
    List<RecommendedIssueRow> rows,
    PersonaResponse persona,
    UUID userId
  ) {
    if (rows.isEmpty()) {
      return Map.of();
    }

    UUID personaId = UUID.fromString(persona.id());
    String personaSnapshotHash = personaService.buildPersonaSnapshotHash(
      userId,
      personaId
    );
    Map<UUID, RecommendationReasonCacheKey> cacheKeyByIssueId =
      buildCacheKeys(rows);
    Map<RecommendationReasonCacheKey, String> cachedReasons =
      reasonCacheRepository.findCachedReasons(
        personaId,
        personaSnapshotHash,
        RECOMMENDATION_REASON_PROMPT_VERSION,
        cacheKeyByIssueId.values().stream().toList()
      );

    Map<String, String> reasonsByIssueId = new HashMap<>();
    rows.forEach(row -> {
      String cachedReason = cachedReasons.get(cacheKeyByIssueId.get(row.issueId()));
      if (!value(cachedReason).isBlank()) {
        reasonsByIssueId.put(row.issueId().toString(), cachedReason);
      }
    });

    List<RecommendedIssueRow> missingRows = rows
      .stream()
      .filter(row -> !reasonsByIssueId.containsKey(row.issueId().toString()))
      .toList();

    if (missingRows.isEmpty()) {
      log.info(
        "[personalized-recommendation] reason_cache_hit userId={} personaId={} rows={}",
        userId,
        persona.id(),
        rows.size()
      );
      return reasonsByIssueId;
    }

    List<RecommendationReasonCacheWrite> cacheWrites = new ArrayList<>();
    int generatedReasonCount = 0;
    for (RecommendedIssueRow missingRow : missingRows) {
      AiPersonalizedIssueRecommendationReasonResponse response =
        aiGatewayService.generatePersonalizedRecommendationReasons(
          buildAiReasonRequest(List.of(missingRow), persona),
          "recommendation-" + missingRow.issueId() + "-" + UUID.randomUUID(),
          null,
          userId.toString()
        );

      response
        .reasons()
        .forEach(reason -> {
          String issueId = value(reason.issue_id());
          String recommendationReason = value(reason.recommendation_reason());
          if (!issueId.isBlank() && !recommendationReason.isBlank()) {
            reasonsByIssueId.put(issueId, recommendationReason);
          }
        });

      if (isCacheableReasonResponse(response)) {
        List<RecommendationReasonCacheWrite> responseWrites = response
          .reasons()
          .stream()
          .map(reason ->
            toCacheWrite(
              reason,
              cacheKeyByIssueId,
              response.model(),
              response.source()
            )
          )
          .filter(write -> write != null)
          .toList();
        cacheWrites.addAll(responseWrites);
        generatedReasonCount += responseWrites.size();
      }
    }

    if (!cacheWrites.isEmpty()) {
      reasonCacheRepository.upsertReasons(
        personaId,
        personaSnapshotHash,
        RECOMMENDATION_REASON_PROMPT_VERSION,
        cacheWrites
      );
    }

    log.info(
      "[personalized-recommendation] reason_generation_done userId={} personaId={} rows={} cacheHits={} aiRequests={} generatedReasons={}",
      userId,
      persona.id(),
      rows.size(),
      cachedReasons.size(),
      missingRows.size(),
      generatedReasonCount
    );
    return reasonsByIssueId;
  }

  private Map<UUID, RecommendationReasonCacheKey> buildCacheKeys(
    List<RecommendedIssueRow> rows
  ) {
    Map<UUID, RecommendationReasonCacheKey> cacheKeyByIssueId = new HashMap<>();
    rows.forEach(row ->
      cacheKeyByIssueId.put(
        row.issueId(),
        new RecommendationReasonCacheKey(
          row.issueId(),
          buildIssueContextHash(row)
        )
      )
    );
    return cacheKeyByIssueId;
  }

  private String buildIssueContextHash(RecommendedIssueRow row) {
    return sha256Hex(
      String.join(
        "\n",
        "issue_id=" + row.issueId(),
        "pipeline_run_id=" + row.pipelineRunId(),
        "title=" + cacheValue(row.issueTitle()),
        "summary=" + cacheValue(row.issueSummary()),
        "country_name=" + cacheValue(row.countryName()),
        "category=" + cacheValue(row.category()),
        "matched_label=" + cacheValue(matchedLabel(row)),
        "matched_group=" + cacheValue(matchedGroup(row)),
        "issue_summary_prompt_version=" + cacheValue(issueSummaryPromptVersion)
      )
    );
  }

  private RecommendationReasonCacheWrite toCacheWrite(
    AiPersonalizedIssueRecommendationReasonResponse.RecommendationReason reason,
    Map<UUID, RecommendationReasonCacheKey> cacheKeyByIssueId,
    String model,
    String source
  ) {
    String issueId = value(reason.issue_id());
    String recommendationReason = value(reason.recommendation_reason());
    if (issueId.isBlank() || recommendationReason.isBlank()) {
      return null;
    }

    UUID parsedIssueId;
    try {
      parsedIssueId = UUID.fromString(issueId);
    } catch (IllegalArgumentException exception) {
      return null;
    }

    RecommendationReasonCacheKey cacheKey = cacheKeyByIssueId.get(parsedIssueId);
    if (cacheKey == null) {
      return null;
    }

    return new RecommendationReasonCacheWrite(
      parsedIssueId,
      cacheKey.issueContextHash(),
      recommendationReason,
      value(model).isBlank() ? null : value(model),
      value(source).isBlank() ? null : value(source)
    );
  }

  private boolean isCacheableReasonResponse(
    AiPersonalizedIssueRecommendationReasonResponse response
  ) {
    return response != null && value(response.source()).startsWith("llm-");
  }

  private AiPersonalizedIssueRecommendationReasonRequest buildAiReasonRequest(
    List<RecommendedIssueRow> rows,
    PersonaResponse persona
  ) {
    return new AiPersonalizedIssueRecommendationReasonRequest(
      buildPersonaPayload(persona),
      rows
        .stream()
        .map(row -> {
          BigDecimal importanceScore = toScore(row.hotScore());
          BigDecimal relevanceScore = toRelevanceScore(row, importanceScore);
          return new IssuePayload(
            row.issueId().toString(),
            value(row.issueTitle()),
            value(row.issueSummary()),
            value(row.countryName()),
            value(row.category()),
            matchedLabel(row),
            matchedGroup(row),
            relevanceScore,
            importanceScore
          );
        })
        .toList(),
      new GenerationPayload(
        "ko",
        RECOMMENDATION_REASON_PROMPT_VERSION,
        MAX_RECOMMENDATION_REASON_CHARS
      )
    );
  }

  private PersonaPayload buildPersonaPayload(PersonaResponse persona) {
    UserProfilePayload personProfile = PERSON.equals(persona.perspectiveType())
      ? buildUserProfilePayload(persona)
      : null;
    CompanyProfilePayload companyProfile = COMPANY.equals(persona.perspectiveType())
      ? new CompanyProfilePayload(
        persona.companyProfile() == null
          ? null
          : persona.companyProfile().companyContext(),
        buildCompanyKeywordsPayload(persona)
      )
      : null;

    return new PersonaPayload(
      persona.id(),
      persona.name(),
      persona.perspectiveType(),
      persona.explanationLevel(),
      personProfile,
      companyProfile
    );
  }

  private UserProfilePayload buildUserProfilePayload(PersonaResponse persona) {
    return new UserProfilePayload(
      new SelectedOptionPayload(
        persona.personProfile() == null
          ? null
          : persona.personProfile().careerStatus(),
        labelCareerStatus(
          persona.personProfile() == null
            ? null
            : persona.personProfile().careerStatus()
        )
      ),
      persona.explanationLevel(),
      toAiPersonaOptions(persona.jobCategories().roles()),
      toAiPersonaOptions(persona.jobCategories().industries()),
      toAiPersonaOptions(persona.interestTopics()),
      toAiPersonaOptions(persona.assetTopics())
    );
  }

  private CompanyKeywordsPayload buildCompanyKeywordsPayload(
    PersonaResponse persona
  ) {
    if (persona.companyProfile() == null || persona.companyProfile().keywords() == null) {
      return CompanyKeywordsPayload.empty();
    }
    PersonaResponse.CompanyKeywordsResponse keywords = persona.companyProfile()
      .keywords();
    return new CompanyKeywordsPayload(
      toAiPersonaOptions(keywords.industries()),
      toAiPersonaOptions(keywords.businessModels()),
      toAiPersonaOptions(keywords.customers()),
      toAiPersonaOptions(keywords.sensitiveIssues()),
      toAiPersonaOptions(keywords.risks()),
      toAiPersonaOptions(keywords.opportunities())
    );
  }

  private List<SelectedOptionPayload> toAiPersonaOptions(
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return List.of();
    }

    return options
      .stream()
      .map(option ->
        new SelectedOptionPayload(
          value(option.code()),
          value(option.label())
        )
      )
      .filter(option ->
        option.code() != null ||
        option.label() != null
      )
      .toList();
  }

  private String matchedLabel(RecommendedIssueRow row) {
    if (COMPANY.equalsIgnoreCase(value(row.perspectiveType()))) {
      return value(row.companyMatchLabel());
    }
    return value(row.personalMatchLabel());
  }

  private String matchedGroup(RecommendedIssueRow row) {
    if (COMPANY.equalsIgnoreCase(value(row.perspectiveType()))) {
      return value(row.companyMatchGroup());
    }
    return value(row.personalMatchGroup());
  }

  private String labelCareerStatus(String careerStatus) {
    String normalized = value(careerStatus);
    return CAREER_STATUS_LABELS.getOrDefault(normalized, normalized);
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

  private String cacheValue(String value) {
    return value(value).replaceAll("\\s+", " ");
  }

  private String sha256Hex(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value(value).getBytes(StandardCharsets.UTF_8));
      StringBuilder builder = new StringBuilder(hash.length * 2);
      for (byte item : hash) {
        builder.append("%02x".formatted(item));
      }
      return builder.toString();
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is not available.", exception);
    }
  }
}
