package zigubon.backend.domain.issue.service;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryCandidateRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;

@Service
public class IssueSummaryBootstrapService {

  private final CountryIssueFeedRepository countryIssueFeedRepository;
  private final IssueSummaryGenerationService issueSummaryGenerationService;
  private final int rootLimitPerCountry;

  public IssueSummaryBootstrapService(
    CountryIssueFeedRepository countryIssueFeedRepository,
    IssueSummaryGenerationService issueSummaryGenerationService,
    @Value("${app.issue-summary.bootstrap.root-limit-per-country:10}")
    int rootLimitPerCountry
  ) {
    this.countryIssueFeedRepository = countryIssueFeedRepository;
    this.issueSummaryGenerationService = issueSummaryGenerationService;
    this.rootLimitPerCountry = rootLimitPerCountry;
  }

  public IssueSummaryBootstrapReport ensureLatestPipelineSummaries() {
    PipelineRunRow pipelineRun = countryIssueFeedRepository
      .findLatestPipelineRun()
      .orElse(null);
    if (pipelineRun == null) {
      return new IssueSummaryBootstrapReport(0, 0, 0, 0);
    }

    List<IssueSummaryCandidateRow> candidates =
      countryIssueFeedRepository.findDisplayIssueSummaryCandidates(
        pipelineRun.id(),
        rootLimitPerCountry
      );

    int generated = 0;
    int skipped = 0;
    int failed = 0;

    for (IssueSummaryCandidateRow candidate : candidates) {
      try {
        IssueSummaryGenerationService.IssueSummaryEnsureResult result =
          issueSummaryGenerationService.ensureIssueSummary(
            candidate.id(),
            "startup-summary-" + candidate.id(),
            "startup-summary:pipeline-" + pipelineRun.id(),
            null
          );

        if ("GENERATED".equals(result.status())) {
          generated++;
        } else {
          skipped++;
        }
      } catch (RuntimeException ignored) {
        failed++;
      }
    }

    return new IssueSummaryBootstrapReport(
      candidates.size(),
      generated,
      skipped,
      failed
    );
  }

  public record IssueSummaryBootstrapReport(
    int total,
    int generated,
    int skipped,
    int failed
  ) {}
}
