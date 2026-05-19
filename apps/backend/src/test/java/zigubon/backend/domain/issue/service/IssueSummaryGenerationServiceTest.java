package zigubon.backend.domain.issue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import zigubon.backend.domain.ai.dto.request.AiNewsSummaryRequest;
import zigubon.backend.domain.ai.dto.response.AiNewsSummaryResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.issue.dto.response.IssueSummaryGenerationResponse;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummarySourceArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryStateRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryTargetRow;
import zigubon.backend.global.exception.BusinessException;

class IssueSummaryGenerationServiceTest {

  private static final int SOURCE_ARTICLE_LIMIT = 100;
  private static final String PROMPT_VERSION = "news-summary-v11";

  private final CountryIssueFeedRepository repository = mock(
    CountryIssueFeedRepository.class
  );
  private final AiGatewayService aiGatewayService = mock(AiGatewayService.class);
  private final IssueSummaryGenerationService service =
    new IssueSummaryGenerationService(
      repository,
      aiGatewayService,
      PROMPT_VERSION
    );

  @Test
  void ensureIssueSummarySkipsReadySummaryWhenSourceArticlesAreUnchanged() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "기존 기사");
    IssueSummaryStateRow readyState = readyState();

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(readyState));
    when(repository.existsIssueArticleChangedAfter(issueId, readyState.updatedAt()))
      .thenReturn(false);
    when(repository.findIssueSummaryArticleIds(issueId, SOURCE_ARTICLE_LIMIT))
      .thenReturn(List.of(article.id()));

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-1", "trace-1", null);

    assertThat(result.status()).isEqualTo("SKIPPED");
    assertThat(result.reason()).isEqualTo("READY_SUMMARY_SOURCE_UNCHANGED");
    assertThat(result.usedArticleCount()).isNull();
    verify(aiGatewayService, never())
      .summarizeNewsIssue(any(AiNewsSummaryRequest.class), any(), any(), any());
    verify(repository, never())
      .upsertIssueSummary(any(), any(), any(), any(), any(), any(), any(), any());
  }

  @Test
  void ensureIssueSummarySkipsReadySummaryWhenSourceHashMatches() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow firstArticle = article(
      UUID.randomUUID(),
      "관련 기사"
    );
    IssueSummarySourceArticleRow secondArticle = article(
      UUID.randomUUID(),
      "검증 제외된 후보 기사"
    );
    IssueSummaryStateRow readyState = readyState(
      PROMPT_VERSION,
      sourceArticleIdsHash(List.of(firstArticle.id(), secondArticle.id()))
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(firstArticle, secondArticle));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(readyState));
    when(repository.existsIssueArticleChangedAfter(issueId, readyState.updatedAt()))
      .thenReturn(false);

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-hash", "trace-hash", null);

    assertThat(result.status()).isEqualTo("SKIPPED");
    assertThat(result.reason()).isEqualTo("READY_SUMMARY_SOURCE_UNCHANGED");
    assertThat(result.usedArticleCount()).isNull();
    verify(repository, never())
      .findIssueSummaryArticleIds(issueId, SOURCE_ARTICLE_LIMIT);
    verify(aiGatewayService, never())
      .summarizeNewsIssue(any(AiNewsSummaryRequest.class), any(), any(), any());
  }

  @Test
  void ensureIssueSummarySkipsReadySubIssueSummaryWithoutBackgroundWhenSourceHashMatches() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "서브 쟁점 기사");
    IssueSummaryStateRow readySummaryOnlyState = new IssueSummaryStateRow(
      "READY",
      true,
      false,
      PROMPT_VERSION,
      sourceArticleIdsHash(List.of(article.id())),
      null,
      OffsetDateTime.parse("2026-05-07T12:00:00+09:00")
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId, "SUB")));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(readySummaryOnlyState));
    when(
      repository.existsIssueArticleChangedAfter(
        issueId,
        readySummaryOnlyState.updatedAt()
      )
    )
      .thenReturn(false);

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-sub-ready", "trace-sub-ready", null);

    assertThat(result.status()).isEqualTo("SKIPPED");
    assertThat(result.reason()).isEqualTo("READY_SUMMARY_SOURCE_UNCHANGED");
    verify(repository, never())
      .findIssueSummaryArticleIds(issueId, SOURCE_ARTICLE_LIMIT);
    verify(aiGatewayService, never())
      .summarizeNewsIssue(any(AiNewsSummaryRequest.class), any(), any(), any());
  }

  @Test
  void ensureIssueSummarySkipsWithoutAiCallWhenSourceArticlesAreEmpty() {
    UUID issueId = UUID.randomUUID();

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of());
    when(repository.findIssueSummaryState(issueId)).thenReturn(Optional.empty());

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(
        issueId,
        "request-empty-source",
        "trace-empty-source",
        null
      );

    assertThat(result.status()).isEqualTo("SKIPPED");
    assertThat(result.reason()).isEqualTo("SOURCE_ARTICLES_NOT_FOUND");
    assertThat(result.sourceArticleCount()).isZero();
    assertThat(result.usedArticleCount()).isNull();
    verify(repository)
      .markIssueSummaryFailed(
        eq(issueId),
        eq("ISSUE_SUMMARY_SOURCE_NOT_FOUND"),
        any()
      );
    verify(aiGatewayService, never())
      .summarizeNewsIssue(any(AiNewsSummaryRequest.class), any(), any(), any());
  }

  @Test
  void ensureIssueSummaryRegeneratesReadySummaryWhenPromptVersionChanged() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "기존 기사");
    IssueSummaryStateRow legacyState = readyState("legacy");

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(legacyState));
    when(
      repository.existsIssueArticleChangedAfter(issueId, legacyState.updatedAt())
    )
      .thenReturn(false);
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("반도체"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-version"),
        eq("trace-version"),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "ROOT",
          "새 요약",
          "새 배경",
          PROMPT_VERSION,
          "test-model",
          List.of(article.id().toString()),
          List.of()
        )
      );

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-version", "trace-version", null);

    assertThat(result.status()).isEqualTo("GENERATED");
    assertThat(result.reason()).isEqualTo("MISSING_OR_SOURCE_CHANGED");
    assertThat(result.usedArticleCount()).isEqualTo(1);
    verify(repository, never())
      .findIssueSummaryArticleIds(issueId, SOURCE_ARTICLE_LIMIT);
    verify(repository)
      .upsertIssueSummary(
        eq(issueId),
        eq("새 요약"),
        eq("새 배경"),
        eq(PROMPT_VERSION),
        eq("test-model"),
        any(),
        eq("NORMAL"), any()
      );
  }

  @Test
  void ensureIssueSummarySkipsReadyExtractiveFallbackSummaryWhenSourceHashMatches() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "배우 인터뷰");
    IssueSummaryStateRow fallbackState = new IssueSummaryStateRow(
      "READY",
      true,
      true,
      PROMPT_VERSION,
      sourceArticleIdsHash(List.of(article.id())),
      "EXTRACTIVE_FALLBACK",
      null,
      OffsetDateTime.parse("2026-05-07T12:00:00+09:00")
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(fallbackState));
    when(
      repository.existsIssueArticleChangedAfter(issueId, fallbackState.updatedAt())
    )
      .thenReturn(false);

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-fallback", "trace-fallback", null);

    assertThat(result.status()).isEqualTo("SKIPPED");
    assertThat(result.reason()).isEqualTo("READY_SUMMARY_SOURCE_UNCHANGED");
    assertThat(result.usedArticleCount()).isNull();
    verify(repository, never())
      .findIssueSummaryArticleIds(issueId, SOURCE_ARTICLE_LIMIT);
    verify(repository, never()).findIssueKeywords(issueId);
    verify(aiGatewayService, never())
      .summarizeNewsIssue(any(AiNewsSummaryRequest.class), any(), any(), any());
  }

  @Test
  void ensureIssueSummaryDoesNotReuseEmptyFallbackSummary() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "근거 부족 기사");
    IssueSummaryStateRow emptyFallbackState = new IssueSummaryStateRow(
      "READY",
      true,
      true,
      PROMPT_VERSION,
      sourceArticleIdsHash(List.of(article.id())),
      "EMPTY_FALLBACK",
      null,
      OffsetDateTime.parse("2026-05-07T12:00:00+09:00")
    );
    stubSummaryRegeneration(
      issueId,
      article,
      "request-empty-reuse",
      "trace-empty-reuse"
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(emptyFallbackState));

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(
        issueId,
        "request-empty-reuse",
        "trace-empty-reuse",
        null
      );

    assertThat(result.status()).isEqualTo("GENERATED");
    verify(aiGatewayService)
      .summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-empty-reuse"),
        eq("trace-empty-reuse"),
        isNull()
      );
  }

  @Test
  void ensureIssueSummaryDoesNotReuseFailedSummaryWithoutStoredText() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "실패 후 재시도 기사");
    IssueSummaryStateRow failedState = new IssueSummaryStateRow(
      "FAILED",
      false,
      false,
      PROMPT_VERSION,
      sourceArticleIdsHash(List.of(article.id())),
      null,
      null,
      OffsetDateTime.parse("2026-05-07T12:00:00+09:00")
    );
    stubSummaryRegeneration(issueId, article, "request-failed", "trace-failed");

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId)).thenReturn(Optional.of(failedState));

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-failed", "trace-failed", null);

    assertThat(result.status()).isEqualTo("GENERATED");
    verify(aiGatewayService)
      .summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-failed"),
        eq("trace-failed"),
        isNull()
      );
  }

  @Test
  void ensureIssueSummaryDoesNotReuseRootExtractiveFallbackWithoutBackground() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(UUID.randomUUID(), "배경 없는 기사");
    IssueSummaryStateRow summaryOnlyFallbackState = new IssueSummaryStateRow(
      "READY",
      true,
      false,
      PROMPT_VERSION,
      sourceArticleIdsHash(List.of(article.id())),
      "EXTRACTIVE_FALLBACK",
      null,
      OffsetDateTime.parse("2026-05-07T12:00:00+09:00")
    );
    stubSummaryRegeneration(
      issueId,
      article,
      "request-fallback-no-bg",
      "trace-fallback-no-bg"
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(summaryOnlyFallbackState));
    when(
      repository.existsIssueArticleChangedAfter(
        issueId,
        summaryOnlyFallbackState.updatedAt()
      )
    )
      .thenReturn(false);

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(
        issueId,
        "request-fallback-no-bg",
        "trace-fallback-no-bg",
        null
      );

    assertThat(result.status()).isEqualTo("GENERATED");
    verify(aiGatewayService)
      .summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-fallback-no-bg"),
        eq("trace-fallback-no-bg"),
        isNull()
      );
  }

  @Test
  void ensureIssueSummaryRegeneratesWithClusterArticlesWhenNewIssueArticleExists() {
    UUID issueId = UUID.randomUUID();
    UUID oldArticleId = UUID.randomUUID();
    UUID latestArticleId = UUID.randomUUID();
    IssueSummarySourceArticleRow oldArticle = article(oldArticleId, "기존 기사");
    IssueSummarySourceArticleRow latestArticle = article(
      latestArticleId,
      "새 기사",
      BigDecimal.valueOf(0.91),
      BigDecimal.valueOf(0.84)
    );
    IssueSummaryStateRow readyState = readyState();

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(oldArticle));
    when(repository.findIssueSummaryState(issueId))
      .thenReturn(Optional.of(readyState));
    when(repository.existsIssueArticleChangedAfter(issueId, readyState.updatedAt()))
      .thenReturn(true);
    when(repository.findIssueClusterArticles(issueId, SOURCE_ARTICLE_LIMIT))
      .thenReturn(List.of(latestArticle));
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("반도체"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-2"),
        eq("trace-2"),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "ROOT",
          "새 요약",
          "새 배경",
          PROMPT_VERSION,
          "test-model",
          List.of(latestArticleId.toString()),
          List.of()
        )
      );

    IssueSummaryGenerationService.IssueSummaryEnsureResult result =
      service.ensureIssueSummary(issueId, "request-2", "trace-2", null);

    assertThat(result.status()).isEqualTo("GENERATED");
    assertThat(result.reason()).isEqualTo("MISSING_OR_SOURCE_CHANGED");
    assertThat(result.sourceArticleCount()).isEqualTo(1);
    assertThat(result.usedArticleCount()).isEqualTo(1);

    ArgumentCaptor<AiNewsSummaryRequest> requestCaptor = ArgumentCaptor.forClass(
      AiNewsSummaryRequest.class
    );
    verify(aiGatewayService)
      .summarizeNewsIssue(
        requestCaptor.capture(),
        eq("request-2"),
        eq("trace-2"),
        isNull()
      );
    assertThat(requestCaptor.getValue().articles())
      .extracting(AiNewsSummaryRequest.AiNewsSummaryArticleRequest::id)
      .containsExactly(latestArticleId.toString());
    assertThat(requestCaptor.getValue().articles().get(0).cluster_score())
      .isEqualByComparingTo("0.91");
    assertThat(requestCaptor.getValue().articles().get(0).vector_similarity())
      .isEqualByComparingTo("0.84");
    verify(repository)
      .upsertIssueSummary(
        eq(issueId),
        eq("새 요약"),
        eq("새 배경"),
        eq(PROMPT_VERSION),
        eq("test-model"),
        any(),
        eq("NORMAL"), any()
      );
    verify(repository).replaceIssueSummaryArticles(
      issueId,
      List.of(latestArticleId)
    );
    verify(repository, never())
      .findIssueSummaryArticleIds(issueId, SOURCE_ARTICLE_LIMIT);
  }

  @Test
  void generateIssueSummaryStoresOnlyAllowedUsedArticleIds() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow firstArticle = article(
      UUID.randomUUID(),
      "반도체 수출 증가"
    );
    IssueSummarySourceArticleRow secondArticle = article(
      UUID.randomUUID(),
      "무관한 후보"
    );
    UUID externalArticleId = UUID.randomUUID();

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(firstArticle, secondArticle));
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("반도체"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-filter"),
        eq("trace-filter"),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "ROOT",
          "새 요약",
          "새 배경", List.of(),
          PROMPT_VERSION,
          "test-model",
          "EXTRACTIVE_FALLBACK",
          List.of(
            externalArticleId.toString(),
            firstArticle.id().toString(),
            "not-a-uuid",
            firstArticle.id().toString()
          ),
          List.of("irrelevant_articles_removed")
        )
      );

    IssueSummaryGenerationResponse response = service.generateIssueSummary(
      issueId,
      "request-filter",
      "trace-filter",
      null
    );

    assertThat(response.sourceArticleCount()).isEqualTo(2);
    assertThat(response.usedArticleCount()).isEqualTo(1);
    assertThat(response.status()).isEqualTo("READY");
    assertThat(response.fallbackType()).isEqualTo("EXTRACTIVE_FALLBACK");
    verify(repository)
      .upsertIssueSummary(
        eq(issueId),
        eq("새 요약"),
        eq("새 배경"),
        eq(PROMPT_VERSION),
        eq("test-model"),
        eq(sourceArticleIdsHash(List.of(firstArticle.id(), secondArticle.id()))),
        eq("EXTRACTIVE_FALLBACK"), any()
      );
    verify(repository).replaceIssueSummaryArticles(
      issueId,
      List.of(firstArticle.id())
    );
  }

  @Test
  void generateIssueSummaryDoesNotCacheEmptyFallbackResponse() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(
      UUID.randomUUID(),
      "반도체 수출 증가"
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("반도체"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-empty-fallback"),
        eq("trace-empty-fallback"),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "ROOT",
          "대체 요약",
          "대체 배경", List.of(),
          PROMPT_VERSION,
          "test-model",
          "EMPTY_FALLBACK",
          List.of(article.id().toString()),
          List.of("llm_fallback")
        )
      );

    assertThatThrownBy(() ->
        service.generateIssueSummary(
          issueId,
          "request-empty-fallback",
          "trace-empty-fallback",
          null
        )
      )
      .isInstanceOf(BusinessException.class)
      .hasMessageContaining("대체 응답");

    verify(repository)
      .markIssueSummaryFailed(
        eq(issueId),
        eq("ISSUE_SUMMARY_AI_FALLBACK_NOT_CACHEABLE"),
        any()
      );
    verify(repository, never())
      .upsertIssueSummary(any(), any(), any(), any(), any(), any(), any(), any());
    verify(repository, never()).replaceIssueSummaryArticles(any(), any());
  }

  @Test
  void generateIssueSummaryFailsWhenAiReturnsNoAllowedUsedArticleIds() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(
      UUID.randomUUID(),
      "반도체 수출 증가"
    );

    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId)));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("반도체"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-empty"),
        eq("trace-empty"),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "ROOT",
          "새 요약",
          "새 배경",
          PROMPT_VERSION,
          "test-model",
          List.of(UUID.randomUUID().toString()),
          List.of("irrelevant_articles_removed")
        )
      );

    assertThatThrownBy(() ->
        service.generateIssueSummary(issueId, "request-empty", "trace-empty", null)
      )
      .isInstanceOf(BusinessException.class)
      .hasMessageContaining("이슈와 관련된 요약 근거 기사");

    verify(repository)
      .markIssueSummaryFailed(
        eq(issueId),
        eq("ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND"),
        any()
      );
    verify(repository, never())
      .upsertIssueSummary(any(), any(), any(), any(), any(), any(), any(), any());
    verify(repository, never()).replaceIssueSummaryArticles(any(), any());
  }

  @Test
  void generateIssueSummaryAllowsSubIssueTarget() {
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow article = article(
      UUID.randomUUID(),
      "우편투표 세부 쟁점"
    );
    when(repository.findIssueSummaryTarget(issueId))
      .thenReturn(Optional.of(target(issueId, "SUB")));
    when(
      repository.findCurrentIssueSummarySourceArticles(
        issueId,
        SOURCE_ARTICLE_LIMIT
      )
    )
      .thenReturn(List.of(article));
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("우편투표"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq("request-sub"),
        eq("trace-sub"),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "SUB",
          "우편투표 절차와 검증 방식을 둘러싼 논쟁이 이어지고 있어요.",
          null,
          PROMPT_VERSION,
          "test-model",
          List.of(article.id().toString()),
          List.of()
        )
      );

    IssueSummaryGenerationResponse response = service.generateIssueSummary(
      issueId,
      "request-sub",
      "trace-sub",
      null
    );

    assertThat(response.issueType()).isEqualTo("SUB");
    assertThat(response.summary()).contains("우편투표");
    assertThat(response.background()).isNull();

    ArgumentCaptor<AiNewsSummaryRequest> requestCaptor = ArgumentCaptor.forClass(
      AiNewsSummaryRequest.class
    );
    verify(aiGatewayService)
      .summarizeNewsIssue(
        requestCaptor.capture(),
        eq("request-sub"),
        eq("trace-sub"),
        isNull()
      );
    assertThat(requestCaptor.getValue().issue_type()).isEqualTo("SUB");
    verify(repository)
      .upsertIssueSummary(
        eq(issueId),
        eq("우편투표 절차와 검증 방식을 둘러싼 논쟁이 이어지고 있어요."),
        isNull(),
        eq(PROMPT_VERSION),
        eq("test-model"),
        eq(sourceArticleIdsHash(List.of(article.id()))),
        eq("NORMAL"), any()
      );
    verify(repository).replaceIssueSummaryArticles(issueId, List.of(article.id()));
  }

  private IssueSummaryTargetRow target(UUID issueId) {
    return target(issueId, "ROOT");
  }

  private void stubSummaryRegeneration(
    UUID issueId,
    IssueSummarySourceArticleRow article,
    String requestId,
    String traceId
  ) {
    when(repository.findIssueKeywords(issueId)).thenReturn(List.of("반도체"));
    when(
      aiGatewayService.summarizeNewsIssue(
        any(AiNewsSummaryRequest.class),
        eq(requestId),
        eq(traceId),
        isNull()
      )
    )
      .thenReturn(
        new AiNewsSummaryResponse(
          issueId.toString(),
          "ROOT",
          "재생성된 요약",
          "재생성된 배경",
          PROMPT_VERSION,
          "test-model",
          List.of(article.id().toString()),
          List.of()
        )
      );
  }

  private IssueSummaryTargetRow target(UUID issueId, String issueType) {
    return new IssueSummaryTargetRow(
      issueId,
      issueType,
      "반도체 수출",
      2,
      BigDecimal.valueOf(99.4),
      "KOR",
      "대한민국"
    );
  }

  private IssueSummaryStateRow readyState() {
    return readyState(PROMPT_VERSION);
  }

  private IssueSummaryStateRow readyState(String promptVersion) {
    return readyState(promptVersion, null);
  }

  private IssueSummaryStateRow readyState(
    String promptVersion,
    String sourceArticleIdsHash
  ) {
    return new IssueSummaryStateRow(
      "READY",
      true,
      true,
      promptVersion,
      sourceArticleIdsHash,
      null,
      OffsetDateTime.parse("2026-05-07T12:00:00+09:00")
    );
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

  private IssueSummarySourceArticleRow article(UUID articleId, String title) {
    return article(articleId, title, null, null);
  }

  private IssueSummarySourceArticleRow article(
    UUID articleId,
    String title,
    BigDecimal clusterScore,
    BigDecimal vectorSimilarity
  ) {
    return new IssueSummarySourceArticleRow(
      articleId,
      title,
      title + " 본문",
      "https://example.com/" + articleId,
      "테스트신문",
      OffsetDateTime.parse("2026-05-07T11:00:00+09:00"),
      "ko",
      "economy",
      clusterScore,
      vectorSimilarity
    );
  }
}
