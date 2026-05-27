package zigubon.backend.domain.issue.service;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryImpactRequest;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryImpactRequest.ArticlePayload;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryImpactRequest.CountryPayload;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryImpactSelectionRequest;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryImpactSelectionResponse;
import zigubon.backend.domain.ai.exception.AiErrorCode;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.issue.dto.response.AiContentStatusResponse;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryCatalogResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueOverviewResponse;
import zigubon.backend.domain.issue.dto.response.CountryPerspectiveSearchCountryResponse;
import zigubon.backend.domain.issue.dto.response.IssueCountryResponse;
import zigubon.backend.domain.issue.dto.response.IssueFeedItemResponse;
import zigubon.backend.domain.issue.dto.response.IssueOverviewItemResponse;
import zigubon.backend.domain.issue.dto.response.IssueSummaryStatusResponse;
import zigubon.backend.domain.issue.dto.response.PipelineRunResponse;
import zigubon.backend.domain.issue.dto.response.PipelineRunTimelineResponse;
import zigubon.backend.domain.issue.dto.response.SubIssueFeedItemResponse;
import zigubon.backend.domain.issue.exception.IssueFeedErrorCode;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.ArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.ActiveCountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.CountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueCountryArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueCountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueOverviewRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryDetailRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryTargetRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PerspectiveSearchCountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.SubIssueArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.SubIssueRow;
import zigubon.backend.domain.issue.service.IssueCountryRelationService.AiIssueCountrySelection;
import zigubon.backend.global.exception.BusinessException;

@Service
@Slf4j
@Transactional(readOnly = true)
public class CountryIssueFeedService {

  private static final String PENDING_SUMMARY_TEXT =
    "요약 정보가 아직 준비되지 않았습니다.";
  private static final int SUMMARY_TITLE_FRAGMENT_MAX_LENGTH = 80;
  private static final Pattern DEGENERATE_REPEATED_CHAR_PATTERN =
    Pattern.compile("(.)\\1{7,}");
  private static final String STATUS_READY = "READY";
  private static final String STATUS_COMPLETED = "COMPLETED";
  private static final String STATUS_FAILED = "FAILED";
  private static final String STATUS_PENDING = "PENDING";
  private static final String STATUS_PROCESSING = "PROCESSING";
  private static final String STATUS_SKIPPED = "SKIPPED";
  private static final String ARTICLE_TITLE_TRANSLATION_PENDING =
    "제목 번역 준비 중입니다.";
  private static final String TITLE_TRANSLATION_READY_MESSAGE = "번역 제목 표시";
  private static final String TITLE_TRANSLATION_PENDING_MESSAGE = "번역 준비 중";
  private static final String TITLE_TRANSLATION_FALLBACK_MESSAGE =
    "원문 제목 표시";
  private static final String SUMMARY_READY_MESSAGE = "요약 표시";
  private static final String SUMMARY_PENDING_MESSAGE = "요약 준비 중";
  private static final String SUMMARY_FALLBACK_MESSAGE = "가벼운 요약 표시";
  private static final String FALLBACK_TYPE_NORMAL = "NORMAL";
  private static final String FALLBACK_TYPE_EXTRACTIVE = "EXTRACTIVE_FALLBACK";
  private static final String FALLBACK_TYPE_EMPTY = "EMPTY_FALLBACK";
  private static final String REASON_SUMMARY_GENERATION_FAILED =
    "ISSUE_SUMMARY_GENERATION_FAILED";
  private static final String REASON_UNSUPPORTED_ISSUE_TYPE =
    "ISSUE_SUMMARY_UNSUPPORTED_ISSUE_TYPE";
  private static final int COUNTRY_IMPACT_ARTICLE_LIMIT = 8;
  private static final ZoneId RESPONSE_ZONE = ZoneId.of("Asia/Seoul");
  private static final int DEFAULT_TIMELINE_DAYS = 30;

  private final CountryIssueFeedRepository countryIssueFeedRepository;
  private final IssueCountryRelationService issueCountryRelationService;
  private final AiGatewayService aiGatewayService;
  private final String newsSummaryPromptVersion;

  public CountryIssueFeedService(
    CountryIssueFeedRepository countryIssueFeedRepository,
    IssueCountryRelationService issueCountryRelationService,
    AiGatewayService aiGatewayService,
    @Value("${app.issue-summary.prompt-version:news-summary-v11}")
    String newsSummaryPromptVersion
  ) {
    this.countryIssueFeedRepository = countryIssueFeedRepository;
    this.issueCountryRelationService = issueCountryRelationService;
    this.aiGatewayService = aiGatewayService;
    this.newsSummaryPromptVersion = newsSummaryPromptVersion;
  }

  @Transactional
  public CountryIssueFeedResponse getCountryIssueFeed(
    String countryCode,
    Long pipelineRunId,
    OffsetDateTime asOf
  ) {
    CountryRow country = countryIssueFeedRepository
      .findCountryByIso3(countryCode)
      .orElseThrow(() -> new BusinessException(IssueFeedErrorCode.COUNTRY_NOT_FOUND));

    PipelineRunRow pipelineRun = resolvePipelineRun(country, pipelineRunId, asOf);
    if (pipelineRun == null) {
      return new CountryIssueFeedResponse(
        country.countryCode(),
        null,
        List.of()
      );
    }

    List<IssueRow> issues = countryIssueFeedRepository.findTopIssues(
      country.id(),
      pipelineRun.id(),
      newsSummaryPromptVersion
    );

    if (issues.isEmpty()) {
      return new CountryIssueFeedResponse(
        country.countryCode(),
        toPipelineRunResponse(pipelineRun),
        List.of()
      );
    }

    return new CountryIssueFeedResponse(
      country.countryCode(),
      toPipelineRunResponse(pipelineRun),
      buildIssueResponses(issues, country.id())
    );
  }

  public List<CountryIssueOverviewResponse> getCountryIssueOverview(
    Long pipelineRunId,
    OffsetDateTime asOf
  ) {
    if (pipelineRunId != null) {
      countryIssueFeedRepository
        .findPipelineRunById(pipelineRunId)
        .orElseThrow(() ->
          new BusinessException(IssueFeedErrorCode.PIPELINE_RUN_NOT_FOUND)
        );
    }

    Map<String, List<IssueOverviewRow>> rowsByCountry =
      countryIssueFeedRepository
        .findCountryIssueOverviews(pipelineRunId, asOf)
        .stream()
        .collect(
          Collectors.groupingBy(
            IssueOverviewRow::countryCode,
            java.util.LinkedHashMap::new,
            Collectors.toList()
          )
        );

    return rowsByCountry
      .entrySet()
      .stream()
      .map(entry -> {
        List<IssueOverviewRow> rows = entry.getValue();
        PipelineRunRow pipelineRun = rows.getFirst().pipelineRun();
        return new CountryIssueOverviewResponse(
          entry.getKey(),
          toPipelineRunResponse(pipelineRun),
          rows.stream().map(this::toIssueOverviewItemResponse).toList()
        );
      })
      .toList();
  }

  public List<CountryCatalogResponse> getActiveCountries() {
    return countryIssueFeedRepository
      .findActiveCountries()
      .stream()
      .map(this::toCountryCatalogResponse)
      .toList();
  }

  public List<CountryPerspectiveSearchCountryResponse> getPerspectiveSearchCountries() {
    return countryIssueFeedRepository
      .findPerspectiveSearchCountries()
      .stream()
      .map(this::toPerspectiveSearchCountryResponse)
      .toList();
  }

  public PipelineRunTimelineResponse getPipelineRunTimeline(
    OffsetDateTime from,
    OffsetDateTime to
  ) {
    OffsetDateTime resolvedTo =
      to != null ? to : OffsetDateTime.now(RESPONSE_ZONE);
    OffsetDateTime resolvedFrom =
      from != null ? from : resolvedTo.minusDays(DEFAULT_TIMELINE_DAYS);

    return new PipelineRunTimelineResponse(
      countryIssueFeedRepository
        .findCompletedPipelineRunsBetween(resolvedFrom, resolvedTo)
        .stream()
        .map(this::toPipelineRunResponse)
        .toList()
    );
  }

  private PipelineRunRow resolvePipelineRun(
    CountryRow country,
    Long pipelineRunId,
    OffsetDateTime asOf
  ) {
    if (pipelineRunId != null) {
      return countryIssueFeedRepository
        .findPipelineRunById(pipelineRunId)
        .orElseThrow(() ->
          new BusinessException(IssueFeedErrorCode.PIPELINE_RUN_NOT_FOUND)
        );
    }

    if (asOf != null) {
      return countryIssueFeedRepository
        .findLatestDisplayablePipelineRunForCountryAsOf(country.id(), asOf)
        .orElse(null);
    }

    return countryIssueFeedRepository
      .findLatestDisplayablePipelineRunForCountry(country.id())
      .orElse(null);
  }

  private List<IssueFeedItemResponse> buildIssueResponses(
    List<IssueRow> issues,
    long selectedCountryId
  ) {
    List<UUID> issueIds = issues.stream().map(IssueRow::id).toList();
    List<SubIssueRow> subIssues = countryIssueFeedRepository.findSubIssues(
      issueIds,
      newsSummaryPromptVersion
    );
    List<UUID> subIssueIds = subIssues.stream().map(SubIssueRow::id).toList();

    Map<UUID, List<SubIssueRow>> subIssuesByIssueId = subIssues
      .stream()
      .collect(Collectors.groupingBy(SubIssueRow::issueId));

    Map<UUID, List<IssueCountryResponse>> issueCountriesByIssueId =
      buildIssueCountryResponseMap(
        countryIssueFeedRepository.findIssueCountries(
          issueIds,
          selectedCountryId
        ),
        countryIssueFeedRepository.findIssueCountryArticles(issueIds),
        issues
          .stream()
          .collect(Collectors.toMap(IssueRow::id, IssueRow::title))
      );

    Map<UUID, List<IssueCountryResponse>> subIssueCountriesBySubIssueId =
      buildIssueCountryResponseMap(
        countryIssueFeedRepository.findIssueCountries(
          subIssueIds,
          selectedCountryId
        ),
        countryIssueFeedRepository.findIssueCountryArticles(subIssueIds),
        subIssues
          .stream()
          .collect(Collectors.toMap(SubIssueRow::id, SubIssueRow::title))
      );

    Map<UUID, List<ArticleSummaryResponse>> issueArticlesByIssueId =
      countryIssueFeedRepository
        .findIssueSummaryArticles(issueIds)
        .stream()
        .collect(
          Collectors.groupingBy(
            IssueArticleRow::issueId,
            Collectors.mapping(
              row -> toArticleSummaryResponse(row.article()),
              Collectors.toList()
            )
          )
        );

    Map<UUID, List<ArticleSummaryResponse>> subIssueArticlesBySubIssueId =
      countryIssueFeedRepository
        .findSubIssueSummaryArticles(subIssueIds)
        .stream()
        .collect(
          Collectors.groupingBy(
            SubIssueArticleRow::subIssueId,
            Collectors.mapping(
              row -> toArticleSummaryResponse(row.article()),
              Collectors.toList()
            )
          )
        );

    Function<SubIssueRow, SubIssueFeedItemResponse> subIssueMapper = subIssue -> {
      List<ArticleSummaryResponse> summaryArticles =
        subIssueArticlesBySubIssueId.getOrDefault(subIssue.id(), List.of());
        return new SubIssueFeedItemResponse(
        subIssue.id().toString(),
        subIssue.title(),
        resolveStoredSummary(subIssue.summary()),
        null,
        subIssue.keywords(),
        subIssue.firstDetectedAt(),
        subIssue.lastDetectedAt(),
        toSubIssueSummaryStatus(subIssue),
        subIssue.hotScore(),
        subIssueCountriesBySubIssueId.getOrDefault(subIssue.id(), List.of()),
        summaryArticles
      );
    };

    return issues
      .stream()
      .map(issue -> {
        List<ArticleSummaryResponse> summaryArticles =
          issueArticlesByIssueId.getOrDefault(issue.id(), List.of());
        return new IssueFeedItemResponse(
          issue.id().toString(),
          issue.title(),
          resolveStoredSummary(issue.summary()),
          issue.background(),
          issue.keywords(),
          issue.firstDetectedAt(),
          issue.lastDetectedAt(),
          toRootIssueSummaryStatus(issue),
          issue.hotScore(),
          issueCountriesByIssueId.getOrDefault(issue.id(), List.of()),
          summaryArticles,
          subIssuesByIssueId
            .getOrDefault(issue.id(), List.of())
            .stream()
            .map(subIssueMapper)
            .toList()
        );
      })
      .toList();
  }

  @Transactional
  public List<IssueCountryResponse> generateIssueRelatedCountries(
    UUID issueId,
    String selectedCountryCode,
    String requestId,
    String traceId,
    String userId
  ) {
    long selectedCountryId = 0;
    if (hasText(selectedCountryCode)) {
      selectedCountryId = countryIssueFeedRepository
        .findCountryByIso3(selectedCountryCode)
        .map(CountryRow::id)
        .orElse(0L);
    }

    UUID relationIssueId = issueId;
    List<IssueCountryRow> countryRows = countryIssueFeedRepository.findIssueCountries(
      List.of(relationIssueId),
      selectedCountryId
    );
    if (countryRows.isEmpty()) {
      int generatedSelectionCount = ensureAiSelectedIssueCountries(
        issueId,
        requestId,
        traceId,
        userId
      );
      if (generatedSelectionCount > 0) {
        List<IssueCountryRow> savedRows = countryIssueFeedRepository
          .findIssueCountries(List.of(relationIssueId), 0);
        if (savedRows.isEmpty()) {
          log.warn(
            "[issue-country-impact] generated countries were not persisted issueId={} requestId={} traceId={} generatedCount={}",
            issueId,
            requestId,
            traceId,
            generatedSelectionCount
          );
          throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
        }
      }
      countryRows = countryIssueFeedRepository.findIssueCountries(
        List.of(relationIssueId),
        selectedCountryId
      );
    }
    String issueTitle = countryIssueFeedRepository
      .findIssueSummaryTarget(relationIssueId)
      .map(target -> target.title())
      .orElse("이 이슈");
    List<IssueCountryArticleRow> articleRows =
      countryIssueFeedRepository.findIssueCountryArticles(
        List.of(relationIssueId)
      );

    return buildIssueCountryResponseMap(
      countryIssueFeedRepository.findIssueCountries(
        List.of(relationIssueId),
        selectedCountryId
      ),
      articleRows,
      Map.of(relationIssueId, issueTitle)
    )
      .getOrDefault(relationIssueId, List.of());
  }

  private int ensureAiSelectedIssueCountries(
    UUID issueId,
    String requestId,
    String traceId,
    String userId
  ) {
    IssueSummaryTargetRow target = countryIssueFeedRepository
      .findIssueSummaryTarget(issueId)
      .orElse(null);
    if (target == null) {
      issueCountryRelationService.replaceIssueCountriesFromAi(issueId, List.of());
      return 0;
    }

    List<IssueArticleRow> articleRows =
      countryIssueFeedRepository.findIssueSummaryArticles(List.of(issueId));
    IssueSummaryDetailRow detail = countryIssueFeedRepository
      .findIssueSummaryDetail(issueId)
      .orElse(null);

    try {
      AiIssueCountryImpactSelectionResponse response = aiGatewayService
        .selectIssueCountryImpacts(
          buildCountryImpactSelectionRequest(target, detail, articleRows),
          requestId,
          traceId,
          userId
        );
      List<AiIssueCountrySelection> selections = toAiIssueCountrySelections(
        response,
        articleRows
      );
      log.info(
        "[issue-country-impact] ai_selection_received issueId={} requestId={} traceId={} responseCountries={} persistableCountries={}",
        issueId,
        requestId,
        traceId,
        response == null || response.countries() == null
          ? 0
          : response.countries().size(),
        selections.size()
      );
      issueCountryRelationService.replaceIssueCountriesFromAi(
        issueId,
        selections
      );
      return selections.size();
    } catch (BusinessException exception) {
      throw exception;
    } catch (RuntimeException ignored) {
      log.warn(
        "[issue-country-impact] ai_selection_failed issueId={} requestId={} traceId={} error={}",
        issueId,
        requestId,
        traceId,
        ignored.getMessage(),
        ignored
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  private AiIssueCountryImpactSelectionRequest buildCountryImpactSelectionRequest(
    IssueSummaryTargetRow target,
    IssueSummaryDetailRow detail,
    List<IssueArticleRow> articleRows
  ) {
    return new AiIssueCountryImpactSelectionRequest(
      target.title(),
      detail == null ? "" : nullToEmpty(detail.summary()),
      detail == null ? "" : nullToEmpty(detail.background()),
      hasText(target.countryCode())
        ? new AiIssueCountryImpactSelectionRequest.CountryPayload(
          target.countryCode(),
          target.countryName(),
          null
        )
        : null,
      articleRows
        .stream()
        .limit(COUNTRY_IMPACT_ARTICLE_LIMIT)
        .map(row -> {
          ArticleRow article = row.article();
          return new AiIssueCountryImpactSelectionRequest.ArticlePayload(
            article.id().toString(),
            articleTitleForAi(article),
            article.sourceName(),
            article.publishedAt() == null ? null : article.publishedAt().toString()
          );
        })
        .toList(),
      countryIssueFeedRepository
        .findPerspectiveSearchCountries()
        .stream()
        .map(country ->
          new AiIssueCountryImpactSelectionRequest.CountryPayload(
            country.countryCode(),
            country.name(),
            null
          )
        )
        .toList()
    );
  }

  private List<AiIssueCountrySelection> toAiIssueCountrySelections(
    AiIssueCountryImpactSelectionResponse response,
    List<IssueArticleRow> articleRows
  ) {
    if (response == null || response.countries() == null) {
      return List.of();
    }

    Map<String, ArticleRow> articleById = articleRows
      .stream()
      .map(IssueArticleRow::article)
      .collect(Collectors.toMap(article -> article.id().toString(), article -> article));
    List<AiIssueCountrySelection> selections = new ArrayList<>();
    for (AiIssueCountryImpactSelectionResponse.CountryImpactPayload country :
      response.countries()) {
      if (!hasText(country.country_code()) || !hasText(country.description())) {
        continue;
      }

      List<UUID> supportingArticleIds = country.supporting_article_ids() == null
        ? List.of()
        : country
          .supporting_article_ids()
          .stream()
          .map(articleById::get)
          .filter(Objects::nonNull)
          .map(ArticleRow::id)
          .distinct()
          .toList();
      int sourceCount = (int) supportingArticleIds
        .stream()
        .map(articleId ->
          articleRows
            .stream()
            .map(IssueArticleRow::article)
            .filter(article -> article.id().equals(articleId))
            .findFirst()
            .map(ArticleRow::sourceName)
            .orElse(null)
        )
        .filter(this::hasText)
        .distinct()
        .count();
      int evidenceArticleCount = Math.max(
        supportingArticleIds.size(),
        country.evidence_article_count() == null
          ? 0
          : Math.max(0, country.evidence_article_count())
      );
      int verifiedSourceCount = Math.max(
        sourceCount,
        country.source_count() == null ? 0 : Math.max(0, country.source_count())
      );

      selections.add(
        new AiIssueCountrySelection(
          country.country_code(),
          country.role(),
          country.score() == null
            ? BigDecimal.valueOf(50)
            : BigDecimal.valueOf(country.score()),
          evidenceArticleCount,
          verifiedSourceCount,
          country.evidence_type(),
          normalizeAiCountryImpactReason(country.description()),
          supportingArticleIds
        )
      );
    }
    return selections;
  }

  private String articleTitleForAi(ArticleRow article) {
    if (hasText(article.translatedTitleKo())) {
      return article.translatedTitleKo().trim();
    }
    return normalizeDisplayText(article.originalTitle());
  }

  private void ensureAiIssueCountryReasons(
    UUID issueId,
    String issueTitle,
    List<IssueCountryRow> countryRows,
    List<IssueCountryArticleRow> articleRows,
    String requestId,
    String traceId,
    String userId
  ) {
    Map<String, List<ArticleSummaryResponse>> articlesByCountry = articleRows
      .stream()
      .collect(
        Collectors.groupingBy(
          IssueCountryArticleRow::countryCode,
          Collectors.mapping(
            row -> toArticleSummaryResponse(row.article()),
            Collectors.toList()
          )
        )
      );

    for (IssueCountryRow row : countryRows) {
      if (!shouldGenerateCountryReason(row.reason())) {
        continue;
      }

      String reason = generateCountryImpactReason(
        issueTitle,
        row,
        articlesByCountry.getOrDefault(row.countryCode(), List.of()),
        requestId,
        traceId,
        userId
      );
      if (!hasText(reason)) {
        continue;
      }

      countryIssueFeedRepository.updateIssueCountryReason(
        issueId,
        row.countryCode(),
        reason
      );
    }
  }

  private boolean shouldGenerateCountryReason(String reason) {
    if (!hasText(reason)) {
      return true;
    }
    return (
      reason.contains("저장된 기사에서") ||
      reason.contains("정책, 시장, 공급망, 외교 관계") ||
      reason.contains("근거 기사") ||
      reason.contains("연결 강도를 계산")
    );
  }

  private String generateCountryImpactReason(
    String issueTitle,
    IssueCountryRow row,
    List<ArticleSummaryResponse> articles,
    String requestId,
    String traceId,
    String userId
  ) {
    try {
      String description = aiGatewayService
        .generateIssueCountryImpact(
          buildCountryImpactRequest(issueTitle, row, articles),
          requestId,
          traceId,
          userId
        )
        .description();
      return normalizeAiCountryImpactReason(description);
    } catch (RuntimeException ignored) {
      return "";
    }
  }

  private AiIssueCountryImpactRequest buildCountryImpactRequest(
    String issueTitle,
    IssueCountryRow row,
    List<ArticleSummaryResponse> articles
  ) {
    return new AiIssueCountryImpactRequest(
      issueTitle,
      new CountryPayload(row.countryCode(), row.countryName()),
      row.role(),
      row.evidenceType(),
      articles
        .stream()
        .limit(5)
        .map(article ->
          new ArticlePayload(
            article.id(),
            article.title(),
            article.sourceName(),
            article.publishedAt() == null
              ? null
              : article.publishedAt().toString()
          )
        )
        .toList()
    );
  }

  private String normalizeAiCountryImpactReason(String value) {
    if (!hasText(value)) {
      return "";
    }

    String normalized = value
      .replaceAll("(?m)^#+\\s*", "")
      .replaceAll("\\s+", " ")
      .trim();
    if (
      (normalized.startsWith("\"") && normalized.endsWith("\"")) ||
      (normalized.startsWith("'") && normalized.endsWith("'"))
    ) {
      normalized = normalized.substring(1, normalized.length() - 1).trim();
    }
    if (normalized.length() <= 650) {
      return normalized;
    }
    return normalized.substring(0, 650).strip() + "...";
  }

  private Map<UUID, List<IssueCountryResponse>> buildIssueCountryResponseMap(
    List<IssueCountryRow> countryRows,
    List<IssueCountryArticleRow> articleRows,
    Map<UUID, String> issueTitleById
  ) {
    Map<String, List<ArticleSummaryResponse>> articlesByIssueCountry =
      articleRows
        .stream()
        .collect(
          Collectors.groupingBy(
            row -> issueCountryKey(row.issueId(), row.countryCode()),
            Collectors.mapping(
              row -> toArticleSummaryResponse(row.article()),
              Collectors.toList()
            )
          )
        );

    return countryRows
      .stream()
      .collect(
        Collectors.groupingBy(
          IssueCountryRow::issueId,
          Collectors.mapping(
            row ->
              toIssueCountryResponse(
                row,
                issueTitleById.getOrDefault(row.issueId(), "이 이슈"),
                articlesByIssueCountry
                  .getOrDefault(
                    issueCountryKey(row.issueId(), row.countryCode()),
                    List.of()
                  )
                  .stream()
                  .limit(3)
                  .toList()
              ),
            Collectors.toList()
          )
        )
      );
  }

  private String issueCountryKey(UUID issueId, String countryCode) {
    return issueId + ":" + countryCode;
  }

  private IssueCountryResponse toIssueCountryResponse(
    IssueCountryRow row,
    String issueTitle,
    List<ArticleSummaryResponse> articles
  ) {
    int evidenceArticleCount = row.evidenceArticleCount();
    int sourceCount = row.sourceCount();
    if ("INFERRED".equalsIgnoreCase(row.evidenceType()) && articles.isEmpty()) {
      evidenceArticleCount = 0;
      sourceCount = 0;
    }

    return new IssueCountryResponse(
      row.countryCode(),
      row.countryName(),
      row.role(),
      row.score(),
      evidenceArticleCount,
      sourceCount,
      row.evidenceType(),
      hasText(row.reason()) ? row.reason() : null,
      articles
    );
  }

  private IssueSummaryStatusResponse toRootIssueSummaryStatus(IssueRow issue) {
    if (isCurrentReadySummary(issue)) {
      return issueSummaryStatus(
        AiContentStatusResponse.ready(SUMMARY_READY_MESSAGE),
        normalizeSummaryFallbackType(issue.summaryFallbackType()),
        null,
        null,
        issue.sourceArticleCount(),
        issue.usedArticleCount()
      );
    }

    if (STATUS_FAILED.equals(issue.summaryStatus())) {
      String reason = resolveFailureReason(
        issue.failureReason(),
        issue.sourceArticleCount()
      );
      if (isEmptySummaryFailure(issue.sourceArticleCount())) {
        return issueSummaryStatus(
          AiContentStatusResponse.skipped(SUMMARY_FALLBACK_MESSAGE),
          FALLBACK_TYPE_EMPTY,
          reason,
          failureMessage(reason),
          issue.sourceArticleCount(),
          issue.usedArticleCount()
        );
      }
      return issueSummaryStatus(
        AiContentStatusResponse.failed(SUMMARY_FALLBACK_MESSAGE),
        null,
        reason,
        failureMessage(reason),
        issue.sourceArticleCount(),
        issue.usedArticleCount()
      );
    }

    if (STATUS_PROCESSING.equals(issue.summaryStatus())) {
      return issueSummaryStatus(
        AiContentStatusResponse.processing(SUMMARY_PENDING_MESSAGE),
        null,
        null,
        issue.sourceArticleCount(),
        issue.usedArticleCount()
      );
    }

    if (issue.sourceArticleCount() <= 0) {
      String reason = IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode();
      return issueSummaryStatus(
        AiContentStatusResponse.skipped(SUMMARY_FALLBACK_MESSAGE),
        FALLBACK_TYPE_EMPTY,
        reason,
        failureMessage(reason),
        issue.sourceArticleCount(),
        issue.usedArticleCount()
      );
    }

    return issueSummaryStatus(
      AiContentStatusResponse.pending(SUMMARY_PENDING_MESSAGE),
      null,
      null,
      issue.sourceArticleCount(),
      issue.usedArticleCount()
    );
  }

  private IssueSummaryStatusResponse toSubIssueSummaryStatus(
    SubIssueRow subIssue
  ) {
    if (isCurrentReadySubIssueSummary(subIssue)) {
      return issueSummaryStatus(
        AiContentStatusResponse.ready(SUMMARY_READY_MESSAGE),
        normalizeSummaryFallbackType(subIssue.summaryFallbackType()),
        null,
        null,
        subIssue.sourceArticleCount(),
        subIssue.usedArticleCount()
      );
    }

    if (STATUS_FAILED.equals(subIssue.summaryStatus())) {
      String reason = resolveFailureReason(
        subIssue.failureReason(),
        subIssue.sourceArticleCount()
      );
      if (isEmptySummaryFailure(subIssue.sourceArticleCount())) {
        return issueSummaryStatus(
          AiContentStatusResponse.skipped(SUMMARY_FALLBACK_MESSAGE),
          FALLBACK_TYPE_EMPTY,
          reason,
          failureMessage(reason),
          subIssue.sourceArticleCount(),
          subIssue.usedArticleCount()
        );
      }
      return issueSummaryStatus(
        AiContentStatusResponse.failed(SUMMARY_FALLBACK_MESSAGE),
        null,
        reason,
        failureMessage(reason),
        subIssue.sourceArticleCount(),
        subIssue.usedArticleCount()
      );
    }

    if (STATUS_PROCESSING.equals(subIssue.summaryStatus())) {
      return issueSummaryStatus(
        AiContentStatusResponse.processing(SUMMARY_PENDING_MESSAGE),
        null,
        null,
        subIssue.sourceArticleCount(),
        subIssue.usedArticleCount()
      );
    }

    if (subIssue.sourceArticleCount() <= 0) {
      String reason = IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode();
      return issueSummaryStatus(
        AiContentStatusResponse.skipped(SUMMARY_FALLBACK_MESSAGE),
        FALLBACK_TYPE_EMPTY,
        reason,
        failureMessage(reason),
        subIssue.sourceArticleCount(),
        subIssue.usedArticleCount()
      );
    }

    return issueSummaryStatus(
      AiContentStatusResponse.pending(SUMMARY_PENDING_MESSAGE),
      null,
      null,
      subIssue.sourceArticleCount(),
      subIssue.usedArticleCount()
    );
  }

  private IssueSummaryStatusResponse issueSummaryStatus(
    AiContentStatusResponse contentStatus,
    String failureReason,
    String failureMessage,
    int sourceArticleCount,
    int usedArticleCount
  ) {
    return issueSummaryStatus(
      contentStatus,
      null,
      failureReason,
      failureMessage,
      sourceArticleCount,
      usedArticleCount
    );
  }

  private IssueSummaryStatusResponse issueSummaryStatus(
    AiContentStatusResponse contentStatus,
    String fallbackType,
    String failureReason,
    String failureMessage,
    int sourceArticleCount,
    int usedArticleCount
  ) {
    return new IssueSummaryStatusResponse(
      contentStatus.status(),
      contentStatus.displayMessage(),
      fallbackType,
      failureReason,
      failureMessage,
      sourceArticleCount,
      usedArticleCount
    );
  }

  private String normalizeSummaryFallbackType(String fallbackType) {
    if (FALLBACK_TYPE_EXTRACTIVE.equals(fallbackType)) {
      return FALLBACK_TYPE_EXTRACTIVE;
    }
    if (FALLBACK_TYPE_EMPTY.equals(fallbackType)) {
      return FALLBACK_TYPE_EMPTY;
    }
    return FALLBACK_TYPE_NORMAL;
  }

  private boolean isEmptySummaryFailure(int sourceArticleCount) {
    return sourceArticleCount <= 0;
  }

  private boolean isCurrentReadySummary(IssueRow issue) {
    return (
      STATUS_READY.equals(issue.summaryStatus()) &&
      hasDisplayableSummary(issue.summary()) &&
      hasText(issue.background())
    );
  }

  private boolean isCurrentReadySubIssueSummary(SubIssueRow subIssue) {
    return (
      STATUS_READY.equals(subIssue.summaryStatus()) &&
      hasDisplayableSummary(subIssue.summary())
    );
  }

  private String resolveFailureReason(
    String storedFailureReason,
    int sourceArticleCount
  ) {
    if (hasText(storedFailureReason)) {
      return storedFailureReason.trim();
    }

    if (sourceArticleCount <= 0) {
      return IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode();
    }

    return REASON_SUMMARY_GENERATION_FAILED;
  }

  private String failureMessage(String reason) {
    if (IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode().equals(reason)) {
      return IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getMessage();
    }
    if (
      IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND.getCode()
        .equals(reason)
    ) {
      return IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND.getMessage();
    }
    if (REASON_UNSUPPORTED_ISSUE_TYPE.equals(reason)) {
      return IssueFeedErrorCode.ISSUE_SUMMARY_UNSUPPORTED_ISSUE_TYPE.getMessage();
    }
    if (reason != null && reason.startsWith("AI-")) {
      return "AI 요약 서버 응답이 불안정합니다.";
    }
    return "요약 근거를 정리하지 못했습니다.";
  }

  private String resolveStoredSummary(String storedSummary) {
    if (hasDisplayableSummary(storedSummary)) {
      return storedSummary.trim();
    }
    return "";
  }

  private String normalizeDisplayText(String value) {
    if (!hasText(value)) {
      return "현재 이슈";
    }

    String normalized = stripDegenerateRepeatedTail(
      value.replaceAll("\\s+", " ").trim()
    );
    if (normalized.length() <= SUMMARY_TITLE_FRAGMENT_MAX_LENGTH) {
      return normalized;
    }

    return normalized.substring(0, SUMMARY_TITLE_FRAGMENT_MAX_LENGTH).strip() + "...";
  }

  private String stripDegenerateRepeatedTail(String value) {
    Matcher matcher = DEGENERATE_REPEATED_CHAR_PATTERN.matcher(value);
    if (!matcher.find()) {
      return value;
    }

    String stripped = value.substring(0, matcher.start()).strip();
    return hasText(stripped) ? stripped : value;
  }

  private boolean hasText(String value) {
    return value != null && !value.isBlank();
  }

  private String nullToEmpty(String value) {
    return value == null ? "" : value.trim();
  }

  private boolean isKoreanOriginal(String language, String title) {
    return "ko".equalsIgnoreCase(language != null ? language.trim() : "") ||
    containsHangul(title);
  }

  private boolean containsHangul(String value) {
    return value != null && value.matches(".*[가-힣].*");
  }

  private boolean hasDisplayableSummary(String value) {
    return hasText(value) && !PENDING_SUMMARY_TEXT.equals(value.trim());
  }

  private PipelineRunResponse toPipelineRunResponse(PipelineRunRow pipelineRun) {
    return new PipelineRunResponse(
      Long.toString(pipelineRun.id()),
      pipelineRun.runAt()
    );
  }

  private IssueOverviewItemResponse toIssueOverviewItemResponse(
    IssueOverviewRow row
  ) {
    IssueRow issue = row.issue();
    return new IssueOverviewItemResponse(
      issue.id().toString(),
      normalizeDisplayText(issue.title()),
      issue.firstDetectedAt(),
      issue.lastDetectedAt(),
      toRootIssueSummaryStatus(issue),
      issue.hotScore()
    );
  }

  private ArticleSummaryResponse toArticleSummaryResponse(ArticleRow article) {
    ArticleTitleDisplay titleDisplay = resolveArticleTitleDisplay(article);
    return new ArticleSummaryResponse(
      article.id().toString(),
      titleDisplay.title(),
      article.url(),
      article.sourceName(),
      article.publishedAt(),
      titleDisplay.status()
    );
  }

  private ArticleTitleDisplay resolveArticleTitleDisplay(ArticleRow article) {
    String storedStatus = normalizeStatus(article.titleTranslationStatus());
    String originalTitle = normalizeDisplayText(article.originalTitle());
    String translatedTitle = article.translatedTitleKo();

    if (
      (STATUS_COMPLETED.equals(storedStatus) || STATUS_READY.equals(storedStatus)) &&
      hasText(translatedTitle)
    ) {
      return new ArticleTitleDisplay(
        normalizeDisplayText(translatedTitle),
        AiContentStatusResponse.ready(TITLE_TRANSLATION_READY_MESSAGE)
      );
    }

    if (
      STATUS_SKIPPED.equals(storedStatus) ||
      isKoreanOriginal(article.originalLanguage(), article.originalTitle())
    ) {
      return new ArticleTitleDisplay(
        originalTitle,
        AiContentStatusResponse.skipped(TITLE_TRANSLATION_FALLBACK_MESSAGE)
      );
    }

    if (STATUS_FAILED.equals(storedStatus)) {
      return new ArticleTitleDisplay(
        originalTitle,
        AiContentStatusResponse.failed(TITLE_TRANSLATION_FALLBACK_MESSAGE)
      );
    }

    if (STATUS_PROCESSING.equals(storedStatus)) {
      return new ArticleTitleDisplay(
        ARTICLE_TITLE_TRANSLATION_PENDING,
        AiContentStatusResponse.processing(TITLE_TRANSLATION_PENDING_MESSAGE)
      );
    }

    return new ArticleTitleDisplay(
      ARTICLE_TITLE_TRANSLATION_PENDING,
      AiContentStatusResponse.pending(TITLE_TRANSLATION_PENDING_MESSAGE)
    );
  }

  private String normalizeStatus(String status) {
    if (!hasText(status)) {
      return STATUS_PENDING;
    }

    return status.trim().toUpperCase();
  }

  private CountryCatalogResponse toCountryCatalogResponse(
    ActiveCountryRow country
  ) {
    return new CountryCatalogResponse(
      country.countryCode(),
      country.iso2(),
      country.name(),
      country.nameEn()
    );
  }

  private CountryPerspectiveSearchCountryResponse toPerspectiveSearchCountryResponse(
    PerspectiveSearchCountryRow country
  ) {
    return new CountryPerspectiveSearchCountryResponse(
      country.countryCode(),
      country.iso2(),
      country.name(),
      country.nameEn(),
      country.searchLang(),
      country.braveCountryCode()
    );
  }

  private record ArticleTitleDisplay(
    String title,
    AiContentStatusResponse status
  ) {}

}
