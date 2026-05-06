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

    List<IssueSummarySourceArticleRow> sourceArticles = countryIssueFeedRepository
      .findIssueSummarySourceArticles(issueId, SUMMARY_SOURCE_ARTICLE_LIMIT);
    if (sourceArticles.isEmpty()) {
      sourceArticles = countryIssueFeedRepository.findIssueClusterArticles(
        issueId,
        SUMMARY_SOURCE_ARTICLE_LIMIT
      );
    }

    if (sourceArticles.isEmpty()) {
      countryIssueFeedRepository.markIssueSummaryFailed(issueId);
      throw new BusinessException(
        IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND
      );
    }

    AiNewsSummaryRequest aiRequest = new AiNewsSummaryRequest(
      issue.id().toString(),
      issue.issueType(),
      issue.title(),
      countryIssueFeedRepository.findIssueKeywords(issueId),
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
      countryIssueFeedRepository.markIssueSummaryFailed(issueId);
      throw exception;
    }

    countryIssueFeedRepository.upsertIssueSummary(
      issueId,
      aiResponse.summary_ko(),
      aiResponse.background_ko()
    );
    countryIssueFeedRepository.replaceIssueSummaryArticles(
      issueId,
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
}
