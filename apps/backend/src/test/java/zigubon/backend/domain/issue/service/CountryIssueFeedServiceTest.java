package zigubon.backend.domain.issue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.CountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;

class CountryIssueFeedServiceTest {

  private static final String PROMPT_VERSION = "news-summary-v6";

  private final CountryIssueFeedRepository repository = mock(
    CountryIssueFeedRepository.class
  );
  private final CountryIssueFeedService service = new CountryIssueFeedService(
    repository,
    PROMPT_VERSION
  );

  @Test
  void getCountryIssueFeedUsesLatestDisplayableRunForRequestedCountry() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-08T14:00:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(2L, runAt)));
    when(repository.findTopIssues(3L, 2L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "미국 선거구 획정 논란",
            "요약",
            "배경",
            BigDecimal.valueOf(90)
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId))).thenReturn(List.of());
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "USA",
      null,
      null
    );

    assertThat(response.countryCode()).isEqualTo("USA");
    assertThat(response.pipelineRun().id()).isEqualTo("2");
    assertThat(response.pipelineRun().runAt()).isEqualTo(runAt);
    assertThat(response.issues())
      .extracting(issue -> issue.title())
      .containsExactly("미국 선거구 획정 논란");
    verify(repository, never()).findLatestPipelineRun();
  }

  @Test
  void getCountryIssueFeedUsesCountrySpecificDisplayableRunForAsOfQuery() {
    OffsetDateTime asOf = OffsetDateTime.parse("2026-05-09T17:00:00+09:00");
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-08T15:00:00+09:00");

    when(repository.findCountryByIso3("JPN"))
      .thenReturn(Optional.of(new CountryRow(4L, "JPN")));
    when(repository.findLatestDisplayablePipelineRunForCountryAsOf(4L, asOf))
      .thenReturn(Optional.of(new PipelineRunRow(9L, runAt)));
    when(repository.findTopIssues(4L, 9L, PROMPT_VERSION)).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "JPN",
      null,
      asOf
    );

    assertThat(response.countryCode()).isEqualTo("JPN");
    assertThat(response.pipelineRun().id()).isEqualTo("9");
    assertThat(response.issues()).isEmpty();
    verify(repository, never()).findLatestPipelineRunAsOf(asOf);
  }
}
