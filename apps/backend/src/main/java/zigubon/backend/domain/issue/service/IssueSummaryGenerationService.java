package zigubon.backend.domain.issue.service;

import java.util.List;
import java.util.UUID;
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

  private static final int SUMMARY_SOURCE_ARTICLE_LIMIT = 8;

  private final CountryIssueFeedRepository countryIssueFeedRepository;
  private final AiGatewayService aiGatewayService;

  public IssueSummaryGenerationService(
    CountryIssueFeedRepository countryIssueFeedRepository,
    AiGatewayService aiGatewayService
  ) {
    this.countryIssueFeedRepository = countryIssueFeedRepository;
    this.aiGatewayService = aiGatewayService;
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
    validateRootIssue(issue);

    List<IssueSummarySourceArticleRow> sourceArticles = findCurrentSourceArticles(
      issueId
    );

    if (sourceArticles.isEmpty()) {
      countryIssueFeedRepository.markIssueSummaryFailed(issueId);
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND
      );
    }

    return generateIssueSummary(issue, sourceArticles, requestId, traceId, userId);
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
    validateRootIssue(issue);

    List<IssueSummarySourceArticleRow> sourceArticles = findCurrentSourceArticles(
      issueId
    );
    List<UUID> currentArticleIds = toArticleIds(sourceArticles);

    IssueSummaryStateRow summaryState = countryIssueFeedRepository
      .findIssueSummaryState(issueId)
      .orElse(null);

    boolean issueArticlesChangedAfterSummary =
      hasIssueArticlesChangedAfterSummary(issueId, summaryState);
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
      if (isReady(summaryState)) {
        return new IssueSummaryEnsureResult(
          issueId,
          "SKIPPED",
          "READY_SUMMARY_WITHOUT_SOURCE_ARTICLES",
          0
        );
      }

      countryIssueFeedRepository.markIssueSummaryFailed(issueId);
      return new IssueSummaryEnsureResult(
        issueId,
        "SKIPPED",
        "SOURCE_ARTICLES_NOT_FOUND",
        0
      );
    }

    if (
      !issueArticlesChangedAfterSummary &&
      isReusableSummary(issueId, summaryState, currentArticleIds)
    ) {
      return new IssueSummaryEnsureResult(
        issueId,
        "SKIPPED",
        "READY_SUMMARY_SOURCE_UNCHANGED",
        sourceArticles.size()
      );
    }

    generateIssueSummary(issue, sourceArticles, requestId, traceId, userId);
    return new IssueSummaryEnsureResult(
      issueId,
      "GENERATED",
      "MISSING_OR_SOURCE_CHANGED",
      sourceArticles.size()
    );
  }

  private IssueSummaryGenerationResponse generateIssueSummary(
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
      countryIssueFeedRepository.markIssueSummaryFailed(issue.id());
      throw exception;
    }

    countryIssueFeedRepository.upsertIssueSummary(
      issue.id(),
      aiResponse.summary_ko(),
      aiResponse.background_ko()
    );
    countryIssueFeedRepository.replaceIssueSummaryArticles(
      issue.id(),
      sourceArticles.stream().map(IssueSummarySourceArticleRow::id).toList()
    );

    return new IssueSummaryGenerationResponse(
      issue.id().toString(),
      issue.issueType(),
      aiResponse.summary_ko(),
      aiResponse.background_ko(),
      "READY",
      aiResponse.prompt_version(),
      aiResponse.model(),
      sourceArticles.size(),
      aiResponse.warnings() == null ? List.of() : aiResponse.warnings()
    );
  }

  private boolean hasIssueArticlesChangedAfterSummary(
    UUID issueId,
    IssueSummaryStateRow summaryState
  ) {
    return (
      isReady(summaryState) &&
      countryIssueFeedRepository.existsIssueArticleChangedAfter(
        issueId,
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

  private void validateRootIssue(IssueSummaryTargetRow issue) {
    if (!"ROOT".equals(issue.issueType())) {
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_UNSUPPORTED_ISSUE_TYPE
      );
    }
  }

  private boolean isReusableSummary(
    UUID issueId,
    IssueSummaryStateRow summaryState,
    List<UUID> currentArticleIds
  ) {
    if (!isReady(summaryState)) {
      return false;
    }

    // issue_summary_articles를 현재 요약이 사용한 근거 기사 지문처럼 본다.
    // 향후 1시간 뉴스 파이프라인에서는 별도 source hash/updatedAt 기준으로 확장한다.
    List<UUID> previousArticleIds =
      countryIssueFeedRepository.findIssueSummaryArticleIds(
        issueId,
        SUMMARY_SOURCE_ARTICLE_LIMIT
      );

    return previousArticleIds.equals(currentArticleIds);
  }

  private boolean isReady(IssueSummaryStateRow summaryState) {
    return (
      summaryState != null &&
      "READY".equals(summaryState.status()) &&
      summaryState.hasSummary() &&
      summaryState.hasBackground()
    );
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
      article.category()
    );
  }

  public record IssueSummaryEnsureResult(
    UUID issueId,
    String status,
    String reason,
    int sourceArticleCount
  ) {}
}
