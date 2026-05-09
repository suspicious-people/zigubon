package zigubon.backend.domain.issue.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryCatalogResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.dto.response.IssueFeedItemResponse;
import zigubon.backend.domain.issue.dto.response.PipelineRunResponse;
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

  private final CountryIssueFeedRepository countryIssueFeedRepository;
  private final String newsSummaryPromptVersion;

  public CountryIssueFeedService(
    CountryIssueFeedRepository countryIssueFeedRepository,
    @Value("${app.issue-summary.prompt-version:news-summary-v6}")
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

    Function<SubIssueRow, SubIssueFeedItemResponse> subIssueMapper = subIssue ->
      new SubIssueFeedItemResponse(
        subIssue.id().toString(),
        subIssue.title(),
        subIssue.summary(),
        null,
        subIssue.hotScore(),
        subIssueArticlesBySubIssueId.getOrDefault(subIssue.id(), List.of())
      );

    return issues
      .stream()
      .map(issue ->
        new IssueFeedItemResponse(
          issue.id().toString(),
          issue.title(),
          issue.summary(),
          issue.background(),
          issue.hotScore(),
          issueArticlesByIssueId.getOrDefault(issue.id(), List.of()),
          subIssuesByIssueId
            .getOrDefault(issue.id(), List.of())
            .stream()
            .map(subIssueMapper)
            .toList()
        )
      )
      .toList();
  }

  private PipelineRunResponse toPipelineRunResponse(PipelineRunRow pipelineRun) {
    return new PipelineRunResponse(
      Long.toString(pipelineRun.id()),
      pipelineRun.runAt()
    );
  }

  private ArticleSummaryResponse toArticleSummaryResponse(ArticleRow article) {
    return new ArticleSummaryResponse(
      article.id().toString(),
      article.title(),
      article.url(),
      article.sourceName(),
      article.publishedAt()
    );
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
}
