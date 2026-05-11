package zigubon.backend.domain.issue.service;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryCandidateRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;

@Service
public class IssueSummaryBootstrapService {

  private static final Logger log = LoggerFactory.getLogger(
    IssueSummaryBootstrapService.class
  );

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
      log.info("[issue-summary-bootstrap] skipped reason=pipeline_run_not_found");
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

    if (log.isInfoEnabled()) {
      log.info(
        "[issue-summary-bootstrap] started pipelineRunId={} candidates={}",
        pipelineRun.id(),
        candidates.size()
      );
    }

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

        if (log.isInfoEnabled()) {
          log.info(
            "[issue-summary-bootstrap] issueId={} issueType={} title=\"{}\" status={} reason={} sourceArticles={}",
            candidate.id(),
            candidate.issueType(),
            candidate.title(),
            result.status(),
            result.reason(),
            result.sourceArticleCount()
          );
        }
      } catch (RuntimeException exception) {
        failed++;
        if (log.isWarnEnabled()) {
          log.warn(
            "[issue-summary-bootstrap] failed issueId={} issueType={} title=\"{}\" error={}",
            candidate.id(),
            candidate.issueType(),
            candidate.title(),
            exception.getMessage()
          );
        }
      }
    }

    if (log.isInfoEnabled()) {
      log.info(
        "[issue-summary-bootstrap] completed pipelineRunId={} total={} generated={} skipped={} failed={}",
        pipelineRun.id(),
        candidates.size(),
        generated,
        skipped,
        failed
      );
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
