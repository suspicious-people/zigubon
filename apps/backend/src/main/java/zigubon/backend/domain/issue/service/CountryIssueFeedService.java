package zigubon.backend.domain.issue.service;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.issue.dto.response.AiContentStatusResponse;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryCatalogResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.dto.response.IssueFeedItemResponse;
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
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.SubIssueArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.SubIssueRow;
import zigubon.backend.global.exception.BusinessException;

@Service
@Transactional(readOnly = true)
public class CountryIssueFeedService {

  private static final String PENDING_SUMMARY_TEXT =
    "요약 정보가 아직 준비되지 않았습니다.";
  private static final int SUMMARY_TITLE_FRAGMENT_MAX_LENGTH = 80;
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
  private static final ZoneId RESPONSE_ZONE = ZoneId.of("Asia/Seoul");
  private static final int DEFAULT_TIMELINE_DAYS = 30;

  private final CountryIssueFeedRepository countryIssueFeedRepository;
  private final String newsSummaryPromptVersion;

  public CountryIssueFeedService(
    CountryIssueFeedRepository countryIssueFeedRepository,
    @Value("${app.issue-summary.prompt-version:news-summary-v9}")
    String newsSummaryPromptVersion
  ) {
    this.countryIssueFeedRepository = countryIssueFeedRepository;
    this.newsSummaryPromptVersion = newsSummaryPromptVersion;
  }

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
      buildIssueResponses(issues)
    );
  }

  public List<CountryCatalogResponse> getActiveCountries() {
    return countryIssueFeedRepository
      .findActiveCountries()
      .stream()
      .map(this::toCountryCatalogResponse)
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

  private List<IssueFeedItemResponse> buildIssueResponses(List<IssueRow> issues) {
    List<UUID> issueIds = issues.stream().map(IssueRow::id).toList();
    List<SubIssueRow> subIssues = countryIssueFeedRepository.findSubIssues(
      issueIds,
      newsSummaryPromptVersion
    );
    List<UUID> subIssueIds = subIssues.stream().map(SubIssueRow::id).toList();

    Map<UUID, List<SubIssueRow>> subIssuesByIssueId = subIssues
      .stream()
      .collect(Collectors.groupingBy(SubIssueRow::issueId));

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
        resolveDisplaySummary(subIssue.title(), subIssue.summary(), summaryArticles),
        null,
        toSubIssueSummaryStatus(subIssue),
        subIssue.hotScore(),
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
          resolveDisplaySummary(issue.title(), issue.summary(), summaryArticles),
          issue.background(),
          toRootIssueSummaryStatus(issue),
          issue.hotScore(),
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
      if (isEmptySummaryFailure(reason, issue.sourceArticleCount())) {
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
        fallbackTypeForFailure(reason, issue.sourceArticleCount()),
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
      if (isEmptySummaryFailure(reason, subIssue.sourceArticleCount())) {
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
        fallbackTypeForFailure(reason, subIssue.sourceArticleCount()),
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

  private boolean isEmptySummaryFailure(String reason, int sourceArticleCount) {
    return (
      sourceArticleCount <= 0 ||
      IssueFeedErrorCode.ISSUE_SUMMARY_SOURCE_NOT_FOUND.getCode().equals(reason) ||
      IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND.getCode()
        .equals(reason)
    );
  }

  private String fallbackTypeForFailure(String reason, int sourceArticleCount) {
    if (sourceArticleCount <= 0) {
      return FALLBACK_TYPE_EMPTY;
    }
    if (
      IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND.getCode()
        .equals(reason)
    ) {
      return FALLBACK_TYPE_EMPTY;
    }
    return FALLBACK_TYPE_EXTRACTIVE;
  }

  private boolean isCurrentReadySummary(IssueRow issue) {
    return (
      STATUS_READY.equals(issue.summaryStatus()) &&
      newsSummaryPromptVersion.equals(issue.promptVersion()) &&
      hasDisplayableSummary(issue.summary()) &&
      hasText(issue.background())
    );
  }

  private boolean isCurrentReadySubIssueSummary(SubIssueRow subIssue) {
    return (
      STATUS_READY.equals(subIssue.summaryStatus()) &&
      newsSummaryPromptVersion.equals(subIssue.promptVersion()) &&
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

  private String resolveDisplaySummary(
    String issueTitle,
    String storedSummary,
    List<ArticleSummaryResponse> summaryArticles
  ) {
    if (hasDisplayableSummary(storedSummary)) {
      return storedSummary.trim();
    }

    String normalizedTitle = normalizeDisplayText(issueTitle);
    String firstArticleTitle = firstArticleTitle(summaryArticles, 0);
    String secondArticleTitle = firstArticleTitle(summaryArticles, 1);

    if (hasText(firstArticleTitle) && hasText(secondArticleTitle)) {
      return "\"%s\" 이슈는 \"%s\" 흐름을 중심으로 다뤄지고 있어요. 함께 살펴볼 부분은 \"%s\" 쟁점이며, 현재 상황을 이해하려면 두 흐름을 같이 보는 것이 좋아요."
        .formatted(normalizedTitle, firstArticleTitle, secondArticleTitle);
    }

    if (hasText(firstArticleTitle)) {
      return "\"%s\" 이슈는 \"%s\" 흐름을 중심으로 다뤄지고 있어요. 현재는 이 사안의 구체적인 전개와 영향을 차분히 살펴볼 필요가 있어요."
        .formatted(normalizedTitle, firstArticleTitle);
    }

    return "\"%s\" 이슈는 현재 주요하게 다뤄지는 사안이에요. 현재는 이 사안의 구체적인 전개와 영향을 차분히 살펴볼 필요가 있어요."
      .formatted(normalizedTitle);
  }

  private String firstArticleTitle(
    List<ArticleSummaryResponse> summaryArticles,
    int index
  ) {
    int koreanTitleIndex = 0;
    for (ArticleSummaryResponse article : summaryArticles) {
      String title = normalizeDisplayText(article.title());
      if (
        !hasText(title) ||
        "현재 이슈".equals(title) ||
        ARTICLE_TITLE_TRANSLATION_PENDING.equals(title) ||
        !containsHangul(title)
      ) {
        continue;
      }
      if (koreanTitleIndex == index) {
        return title;
      }
      koreanTitleIndex++;
    }
    return "";
  }

  private String normalizeDisplayText(String value) {
    if (!hasText(value)) {
      return "현재 이슈";
    }

    String normalized = value.replaceAll("\\s+", " ").trim();
    if (normalized.length() <= SUMMARY_TITLE_FRAGMENT_MAX_LENGTH) {
      return normalized;
    }

    return normalized.substring(0, SUMMARY_TITLE_FRAGMENT_MAX_LENGTH).strip() + "...";
  }

  private boolean hasText(String value) {
    return value != null && !value.isBlank();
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
        translatedTitle.trim(),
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

  private record ArticleTitleDisplay(
    String title,
    AiContentStatusResponse status
  ) {}
}
