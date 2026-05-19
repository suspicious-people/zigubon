package zigubon.backend.domain.issue.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.ai.dto.request.AiNewsSummaryRequest;
import zigubon.backend.domain.ai.dto.request.AiNewsSummaryRequest.AiNewsSummaryArticleRequest;
import zigubon.backend.domain.ai.dto.response.AiNewsSummaryResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.issue.dto.response.IssueSummaryGenerationResponse;
import zigubon.backend.domain.issue.exception.IssueFeedErrorCode;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummarySourceArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryStateRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryTargetRow;
import zigubon.backend.global.exception.BusinessException;

@Service
public class IssueSummaryGenerationService {

  private static final int SUMMARY_SOURCE_ARTICLE_LIMIT = 100;
  private static final String DEFAULT_NEWS_SUMMARY_PROMPT_VERSION =
    "news-summary-v11";
  private static final String STATUS_SKIPPED = "SKIPPED";
  private static final String FALLBACK_TYPE_NORMAL = "NORMAL";
  private static final String FALLBACK_TYPE_EXTRACTIVE = "EXTRACTIVE_FALLBACK";
  private static final String FALLBACK_TYPE_EMPTY = "EMPTY_FALLBACK";
  private static final Set<String> SUMMARY_FALLBACK_TYPES = Set.of(
    FALLBACK_TYPE_NORMAL,
    FALLBACK_TYPE_EXTRACTIVE,
    FALLBACK_TYPE_EMPTY
  );

  private final CountryIssueFeedRepository countryIssueFeedRepository;
  private final AiGatewayService aiGatewayService;
  private final String newsSummaryPromptVersion;

  public IssueSummaryGenerationService(
    CountryIssueFeedRepository countryIssueFeedRepository,
    AiGatewayService aiGatewayService,
    @Value("${app.issue-summary.prompt-version:news-summary-v11}")
    String newsSummaryPromptVersion
  ) {
    this.countryIssueFeedRepository = countryIssueFeedRepository;
    this.aiGatewayService = aiGatewayService;
    this.newsSummaryPromptVersion = normalizePromptVersion(
      newsSummaryPromptVersion
    );
  }

  @Transactional(noRollbackFor = BusinessException.class)
  public IssueSummaryGenerationResponse generateIssueSummary(
    UUID issueId,
    String requestId,
    String traceId,
    String userId
  ) {
    IssueSummaryTargetRow issue = countryIssueFeedRepository
      .findIssueSummaryTarget(issueId)
      .orElseThrow(() -> new BusinessException(IssueFeedErrorCode.ISSUE_NOT_FOUND));
    validateSupportedIssue(issue);

    List<IssueSummarySourceArticleRow> sourceArticles = findCurrentSourceArticles(
      issueId
    );

    if (sourceArticles.isEmpty()) {
      markIssueSummaryFailed(
        issueId,
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode(),
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getMessage()
      );
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND
      );
    }

    return generateIssueSummary(
      issue,
      sourceArticles,
      requestId,
      traceId,
      userId
    )
      .response();
  }

  @Transactional(noRollbackFor = BusinessException.class)
  public IssueSummaryEnsureResult ensureIssueSummary(
    UUID issueId,
    String requestId,
    String traceId,
    String userId
  ) {
    IssueSummaryTargetRow issue = countryIssueFeedRepository
      .findIssueSummaryTarget(issueId)
      .orElseThrow(() -> new BusinessException(IssueFeedErrorCode.ISSUE_NOT_FOUND));
    validateSupportedIssue(issue);

    List<IssueSummarySourceArticleRow> sourceArticles = findCurrentSourceArticles(
      issueId
    );
    List<UUID> currentArticleIds = toArticleIds(sourceArticles);

    IssueSummaryStateRow summaryState = countryIssueFeedRepository
      .findIssueSummaryState(issueId)
      .orElse(null);

    boolean issueArticlesChangedAfterSummary =
      hasIssueArticlesChangedAfterSummary(issue, summaryState);
    if (issueArticlesChangedAfterSummary) {
      List<IssueSummarySourceArticleRow> latestClusterArticles =
        countryIssueFeedRepository.findIssueClusterArticles(
          issueId,
          SUMMARY_SOURCE_ARTICLE_LIMIT
        );
      if (!latestClusterArticles.isEmpty()) {
        sourceArticles = latestClusterArticles;
        currentArticleIds = toArticleIds(sourceArticles);
      }
    }

    if (sourceArticles.isEmpty()) {
      if (isReady(issue, summaryState)) {
        return new IssueSummaryEnsureResult(
          issueId,
          STATUS_SKIPPED,
          "READY_SUMMARY_WITHOUT_SOURCE_ARTICLES",
          0,
          null
        );
      }

      markIssueSummaryFailed(
        issueId,
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode(),
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getMessage()
      );
      return new IssueSummaryEnsureResult(
        issueId,
        STATUS_SKIPPED,
        "SOURCE_ARTICLES_NOT_FOUND",
        0,
        null
      );
    }

    if (
      !issueArticlesChangedAfterSummary &&
      isReusableSummary(issue, summaryState, currentArticleIds)
    ) {
      return new IssueSummaryEnsureResult(
        issueId,
        STATUS_SKIPPED,
        "READY_SUMMARY_SOURCE_UNCHANGED",
        sourceArticles.size(),
        null
      );
    }

    IssueSummaryGenerationOutcome outcome = generateIssueSummary(
      issue,
      sourceArticles,
      requestId,
      traceId,
      userId
    );
    return new IssueSummaryEnsureResult(
      issueId,
      "GENERATED",
      "MISSING_OR_SOURCE_CHANGED",
      outcome.sourceArticleCount(),
      outcome.usedArticleCount()
    );
  }

  private IssueSummaryGenerationOutcome generateIssueSummary(
    IssueSummaryTargetRow issue,
    List<IssueSummarySourceArticleRow> sourceArticles,
    String requestId,
    String traceId,
    String userId
  ) {
    AiNewsSummaryRequest aiRequest = new AiNewsSummaryRequest(
      issue.id().toString(),
      issue.issueType(),
      issue.title(),
      countryIssueFeedRepository.findIssueKeywords(issue.id()),
      issue.countryCode(),
      issue.countryName(),
      issue.articleCount(),
      issue.hotScore(),
      sourceArticles.stream().map(this::toAiArticleRequest).toList()
    );

    AiNewsSummaryResponse aiResponse;
    try {
      aiResponse = aiGatewayService.summarizeNewsIssue(
        aiRequest,
        requestId,
        traceId,
        userId
      );
    } catch (BusinessException exception) {
      markIssueSummaryFailed(issue.id(), exception);
      throw exception;
    }

    List<UUID> sourceArticleIds = toArticleIds(sourceArticles);
    List<UUID> usedArticleIds = resolveUsedArticleIds(aiResponse, sourceArticles);
    if (usedArticleIds.isEmpty()) {
      markIssueSummaryFailed(
        issue.id(),
        IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND.getCode(),
        IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND.getMessage()
      );
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND
      );
    }

    String fallbackType = normalizeFallbackType(aiResponse.fallback_type());
    if (FALLBACK_TYPE_EMPTY.equals(fallbackType)) {
      markIssueSummaryFailed(
        issue.id(),
        IssueFeedErrorCode.ISSUE_SUMMARY_AI_FALLBACK_NOT_CACHEABLE.getCode(),
        IssueFeedErrorCode.ISSUE_SUMMARY_AI_FALLBACK_NOT_CACHEABLE.getMessage()
      );
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_AI_FALLBACK_NOT_CACHEABLE
      );
    }

    countryIssueFeedRepository.upsertIssueSummary(
      issue.id(),
      aiResponse.summary_ko(),
      aiResponse.background_ko(),
      normalizePromptVersion(aiResponse.prompt_version()),
      aiResponse.model(),
      sourceArticleIdsHash(sourceArticleIds),
      fallbackType,
      aiResponse.keywords()
    );
    countryIssueFeedRepository.replaceIssueSummaryArticles(
      issue.id(),
      usedArticleIds
    );

    List<String> warnings = aiResponse.warnings() == null
      ? List.of()
      : aiResponse.warnings();

    return new IssueSummaryGenerationOutcome(
      new IssueSummaryGenerationResponse(
        issue.id().toString(),
        issue.issueType(),
        aiResponse.summary_ko(),
        aiResponse.background_ko(),
        aiResponse.keywords() == null ? List.of() : aiResponse.keywords(),
        "READY",
        aiResponse.prompt_version(),
        aiResponse.model(),
        fallbackType,
        sourceArticles.size(),
        usedArticleIds.size(),
        warnings
      ),
      sourceArticles.size(),
      usedArticleIds.size()
    );
  }

  private List<UUID> resolveUsedArticleIds(
    AiNewsSummaryResponse aiResponse,
    List<IssueSummarySourceArticleRow> sourceArticles
  ) {
    Set<UUID> allowedArticleIds = new LinkedHashSet<>(toArticleIds(sourceArticles));
    if (aiResponse.used_article_ids() == null || aiResponse.used_article_ids().isEmpty()) {
      return List.of();
    }

    LinkedHashSet<UUID> usedArticleIds = new LinkedHashSet<>();
    for (String articleId : aiResponse.used_article_ids()) {
      try {
        UUID parsedArticleId = UUID.fromString(articleId);
        if (allowedArticleIds.contains(parsedArticleId)) {
          usedArticleIds.add(parsedArticleId);
        }
      } catch (IllegalArgumentException ignored) {
        // AI 응답의 잘못된 ID는 저장 근거에서 제외한다.
      }
    }

    return List.copyOf(usedArticleIds);
  }

  private String normalizeFallbackType(String fallbackType) {
    if (fallbackType == null || fallbackType.isBlank()) {
      return FALLBACK_TYPE_NORMAL;
    }
    String normalized = fallbackType.trim();
    if (SUMMARY_FALLBACK_TYPES.contains(normalized)) {
      return normalized;
    }
    return FALLBACK_TYPE_NORMAL;
  }

  private void markIssueSummaryFailed(
    UUID issueId,
    BusinessException exception
  ) {
    markIssueSummaryFailed(
      issueId,
      exception.getErrorCode().getCode(),
      exception.getMessage()
    );
  }

  private void markIssueSummaryFailed(
    UUID issueId,
    String failureReason,
    String failureDetail
  ) {
    countryIssueFeedRepository.markIssueSummaryFailed(
      issueId,
      failureReason,
      failureDetail
    );
  }

  private boolean hasIssueArticlesChangedAfterSummary(
    IssueSummaryTargetRow issue,
    IssueSummaryStateRow summaryState
  ) {
    return (
      isReady(issue, summaryState) &&
      countryIssueFeedRepository.existsIssueArticleChangedAfter(
        issue.id(),
        summaryState.updatedAt()
      )
    );
  }

  private List<IssueSummarySourceArticleRow> findCurrentSourceArticles(
    UUID issueId
  ) {
    return countryIssueFeedRepository.findCurrentIssueSummarySourceArticles(
      issueId,
      SUMMARY_SOURCE_ARTICLE_LIMIT
    );
  }

  private void validateSupportedIssue(IssueSummaryTargetRow issue) {
    if (!"ROOT".equals(issue.issueType()) && !"SUB".equals(issue.issueType())) {
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_UNSUPPORTED_ISSUE_TYPE
      );
    }
  }

  private boolean isReusableSummary(
    IssueSummaryTargetRow issue,
    IssueSummaryStateRow summaryState,
    List<UUID> currentArticleIds
  ) {
    if (!isReady(issue, summaryState)) {
      return false;
    }
    if (!newsSummaryPromptVersion.equals(summaryState.promptVersion())) {
      return false;
    }
    String fallbackType = normalizeFallbackType(summaryState.fallbackType());
    if (
      !FALLBACK_TYPE_NORMAL.equals(fallbackType) &&
      !FALLBACK_TYPE_EXTRACTIVE.equals(fallbackType)
    ) {
      return false;
    }

    if (
      summaryState.sourceArticleIdsHash() != null &&
      !summaryState.sourceArticleIdsHash().isBlank()
    ) {
      return summaryState
        .sourceArticleIdsHash()
        .equals(sourceArticleIdsHash(currentArticleIds));
    }

    // source_article_ids_hash가 없는 기존 데이터에 대해서만 이전 기준을 사용한다.
    List<UUID> previousArticleIds =
      countryIssueFeedRepository.findIssueSummaryArticleIds(
        issue.id(),
        SUMMARY_SOURCE_ARTICLE_LIMIT
      );

    return previousArticleIds.equals(currentArticleIds);
  }

  private boolean isReady(
    IssueSummaryTargetRow issue,
    IssueSummaryStateRow summaryState
  ) {
    String fallbackType = summaryState == null
      ? FALLBACK_TYPE_NORMAL
      : normalizeFallbackType(summaryState.fallbackType());
    return (
      summaryState != null &&
      "READY".equals(summaryState.status()) &&
      !FALLBACK_TYPE_EMPTY.equals(fallbackType) &&
      summaryState.hasSummary() &&
      ("SUB".equals(issue.issueType()) || summaryState.hasBackground())
    );
  }

  private String normalizePromptVersion(String promptVersion) {
    if (promptVersion == null || promptVersion.isBlank()) {
      return DEFAULT_NEWS_SUMMARY_PROMPT_VERSION;
    }
    return promptVersion.trim();
  }

  private String sourceArticleIdsHash(List<UUID> articleIds) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      String joined = String.join(
        "\n",
        articleIds.stream().map(UUID::toString).toList()
      );
      byte[] hash = digest.digest(joined.getBytes(StandardCharsets.UTF_8));
      StringBuilder builder = new StringBuilder(hash.length * 2);
      for (byte item : hash) {
        builder.append("%02x".formatted(item));
      }
      return builder.toString();
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is not available.", exception);
    }
  }

  private List<UUID> toArticleIds(
    List<IssueSummarySourceArticleRow> sourceArticles
  ) {
    return sourceArticles.stream().map(IssueSummarySourceArticleRow::id).toList();
  }

  private AiNewsSummaryArticleRequest toAiArticleRequest(
    IssueSummarySourceArticleRow article
  ) {
    return new AiNewsSummaryArticleRequest(
      article.id().toString(),
      article.title(),
      article.content(),
      article.url(),
      article.sourceName(),
      article.publishedAt(),
      article.language(),
      article.category(),
      article.clusterScore(),
      article.vectorSimilarity()
    );
  }

  public record IssueSummaryEnsureResult(
    UUID issueId,
    String status,
    String reason,
    int sourceArticleCount,
    Integer usedArticleCount
  ) {}

  private record IssueSummaryGenerationOutcome(
    IssueSummaryGenerationResponse response,
    int sourceArticleCount,
    int usedArticleCount
  ) {}
}
