package zigubon.backend.domain.issue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryCandidateRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;

class IssueSummaryBootstrapServiceTest {

  private final CountryIssueFeedRepository repository = mock(
    CountryIssueFeedRepository.class
  );
  private final IssueSummaryGenerationService generationService = mock(
    IssueSummaryGenerationService.class
  );

  @Test
  void ensureLatestPipelineSummariesCapsTotalBootstrapRequests() {
    UUID firstIssueId = UUID.randomUUID();
    UUID secondIssueId = UUID.randomUUID();
    UUID thirdIssueId = UUID.randomUUID();
    IssueSummaryBootstrapService service = new IssueSummaryBootstrapService(
      repository,
      generationService,
      10,
      2
    );

    when(repository.findLatestPipelineRun())
      .thenReturn(
        Optional.of(
          new PipelineRunRow(
            123L,
            OffsetDateTime.parse("2026-05-14T18:00:00+09:00")
          )
        )
      );
    when(repository.findDisplayIssueSummaryCandidates(123L, 10))
      .thenReturn(
        List.of(
          new IssueSummaryCandidateRow(firstIssueId, "ROOT", "첫 번째 이슈"),
          new IssueSummaryCandidateRow(secondIssueId, "ROOT", "두 번째 이슈"),
          new IssueSummaryCandidateRow(thirdIssueId, "ROOT", "세 번째 이슈")
        )
      );
    when(
      generationService.ensureIssueSummary(
        any(UUID.class),
        anyString(),
        anyString(),
        isNull()
      )
    )
      .thenReturn(
        new IssueSummaryGenerationService.IssueSummaryEnsureResult(
          firstIssueId,
          "GENERATED",
          "MISSING_OR_SOURCE_CHANGED",
          1,
          1
        )
      );

    IssueSummaryBootstrapService.IssueSummaryBootstrapReport report =
      service.ensureLatestPipelineSummaries();

    assertThat(report.total()).isEqualTo(2);
    assertThat(report.generated()).isEqualTo(2);
    verify(generationService)
      .ensureIssueSummary(
        firstIssueId,
        "startup-summary-" + firstIssueId,
        "startup-summary:pipeline-123",
        null
      );
    verify(generationService)
      .ensureIssueSummary(
        secondIssueId,
        "startup-summary-" + secondIssueId,
        "startup-summary:pipeline-123",
        null
      );
  }
}
