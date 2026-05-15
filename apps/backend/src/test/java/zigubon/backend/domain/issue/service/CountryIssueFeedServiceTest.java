package zigubon.backend.domain.issue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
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
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.ArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.CountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueArticleRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueCountryRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.PipelineRunRow;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.SubIssueRow;

class CountryIssueFeedServiceTest {

  private static final String PROMPT_VERSION = "news-summary-v6";

  private final CountryIssueFeedRepository repository = mock(
    CountryIssueFeedRepository.class
  );
  private final IssueCountryRelationService issueCountryRelationService = mock(
    IssueCountryRelationService.class
  );
  private final AiGatewayService aiGatewayService = mock(AiGatewayService.class);
  private final CountryIssueFeedService service = new CountryIssueFeedService(
    repository,
    issueCountryRelationService,
    aiGatewayService,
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
            BigDecimal.valueOf(90),
            "READY",
            PROMPT_VERSION,
            null,
            null,
            2,
            0
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId))).thenReturn(List.of());
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());
    when(repository.findIssueCountries(List.of(issueId), 3L))
      .thenReturn(
        List.of(
          new IssueCountryRow(
            issueId,
            "CHN",
            "중국",
            "PRIMARY",
            BigDecimal.valueOf(91.2),
            5,
            3,
            "MIXED",
            "기사에서 중국이 직접 언급되며, 반도체 수출 규제 주제상 핵심 대상 국가로 판단됩니다."
          )
        )
      );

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
    assertThat(response.issues().getFirst().relatedCountries())
      .extracting(country -> country.countryCode())
      .containsExactly("CHN");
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

  @Test
  void summaryArticlesComeOnlyFromVerifiedSummaryArticleLinks() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T18:00:00+09:00");

    when(repository.findCountryByIso3("KOR"))
      .thenReturn(Optional.of(new CountryRow(1L, "KOR")));
    when(repository.findLatestDisplayablePipelineRunForCountry(1L))
      .thenReturn(Optional.of(new PipelineRunRow(30L, runAt)));
    when(repository.findTopIssues(1L, 30L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "한국 반도체 수출 흐름",
            "요약",
            "배경",
            BigDecimal.valueOf(95),
            "READY",
            PROMPT_VERSION,
            null,
            null,
            2,
            0
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId))).thenReturn(List.of());
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "KOR",
      null,
      null
    );

    assertThat(response.issues()).hasSize(1);
    assertThat(response.issues().getFirst().summaryArticles()).isEmpty();
    verify(repository).findIssueSummaryArticles(List.of(issueId));
    verify(repository, never()).findIssueClusterArticles(eq(issueId), anyInt());
  }

  @Test
  void issueFeedMapsSourceMissingFailureToSkippedStatus() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T19:00:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(31L, runAt)));
    when(repository.findTopIssues(3L, 31L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "머스크 OpenAI 증인 신문",
            null,
            null,
            BigDecimal.valueOf(91),
            "FAILED",
            "legacy",
            "ISSUE_SUMMARY_SOURCE_NOT_FOUND",
            "요약에 사용할 근거 기사가 없습니다.",
            0,
            0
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

    assertThat(response.issues()).hasSize(1);
    assertThat(response.issues().getFirst().summaryStatus().status())
      .isEqualTo("SKIPPED");
    assertThat(response.issues().getFirst().summaryStatus().displayMessage())
      .isEqualTo("가벼운 요약 표시");
    assertThat(response.issues().getFirst().summaryStatus().fallbackType())
      .isEqualTo("EMPTY_FALLBACK");
    assertThat(response.issues().getFirst().summaryStatus().failureReason())
      .isEqualTo("ISSUE_SUMMARY_SOURCE_NOT_FOUND");
    assertThat(response.issues().getFirst().summaryStatus().sourceArticleCount())
      .isZero();
    assertThat(response.issues().getFirst().summaryStatus().usedArticleCount())
      .isZero();
  }

  @Test
  void readyExtractiveFallbackSummaryStaysReadyBecauseItIsDisplayable() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T18:30:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(31L, runAt)));
    when(repository.findTopIssues(3L, 31L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "반도체 수출 증가",
            "반도체 수출 증가 흐름이 기사 기반으로 요약됐어요.",
            "수출 증가가 배경으로 다뤄지고 있어요.",
            BigDecimal.valueOf(88),
            "READY",
            PROMPT_VERSION,
            "EXTRACTIVE_FALLBACK",
            null,
            null,
            1,
            1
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

    assertThat(response.issues().getFirst().summaryStatus().status())
      .isEqualTo("READY");
    assertThat(response.issues().getFirst().summaryStatus().fallbackType())
      .isEqualTo("EXTRACTIVE_FALLBACK");
  }

  @Test
  void issueFeedDoesNotLabelStoredFailureAsExtractiveFallbackWithoutSummary() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T19:10:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(32L, runAt)));
    when(repository.findTopIssues(3L, 32L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "머스크 OpenAI 증인 신문",
            null,
            null,
            BigDecimal.valueOf(91),
            "FAILED",
            "legacy",
            "ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND",
            "직접 연결되는 근거 기사가 없습니다.",
            3,
            0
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

    assertThat(response.issues().getFirst().summaryStatus().status())
      .isEqualTo("FAILED");
    assertThat(response.issues().getFirst().summaryStatus().fallbackType())
      .isNull();
    assertThat(response.issues().getFirst().summaryStatus().failureReason())
      .isEqualTo("ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND");
    assertThat(response.issues().getFirst().summaryStatus().sourceArticleCount())
      .isEqualTo(3);
  }

  @Test
  void subIssuePendingSummaryStatusStaysPendingBecauseSummaryIsGenerationTarget() {
    UUID issueId = UUID.randomUUID();
    UUID subIssueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T20:00:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(32L, runAt)));
    when(repository.findTopIssues(3L, 32L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "미국 선거 제도 논쟁",
            "상위 요약",
            "상위 배경",
            BigDecimal.valueOf(89),
            "READY",
            PROMPT_VERSION,
            null,
            null,
            3,
            1
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(
        List.of(
          new SubIssueRow(
            subIssueId,
            issueId,
            "우편투표 세부 쟁점",
            null,
            null,
            BigDecimal.valueOf(71),
            "PENDING",
            null,
            null,
            null,
            2,
            0
          )
        )
      );
    when(repository.findIssueSummaryArticles(List.of(issueId))).thenReturn(List.of());
    when(repository.findSubIssueSummaryArticles(List.of(subIssueId)))
      .thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "USA",
      null,
      null
    );

    assertThat(response.issues().getFirst().subIssues()).hasSize(1);
    assertThat(
      response.issues().getFirst().subIssues().getFirst().summaryStatus().status()
    )
      .isEqualTo("PENDING");
    assertThat(
      response
        .issues()
        .getFirst()
        .subIssues()
        .getFirst()
        .summaryStatus()
        .displayMessage()
    )
      .isEqualTo("요약 준비 중");
    assertThat(
      response
        .issues()
        .getFirst()
        .subIssues()
        .getFirst()
        .summaryStatus()
        .sourceArticleCount()
    )
      .isEqualTo(2);
  }

  @Test
  void pendingSummaryWithoutSourceArticlesReturnsSkippedStatus() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T20:30:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(34L, runAt)));
    when(repository.findTopIssues(3L, 34L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "근거 부족 이슈",
            null,
            null,
            BigDecimal.valueOf(70),
            "PENDING",
            null,
            null,
            null,
            0,
            0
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

    assertThat(response.issues().getFirst().summaryStatus().status())
      .isEqualTo("SKIPPED");
    assertThat(response.issues().getFirst().summaryStatus().failureReason())
      .isEqualTo("ISSUE_SUMMARY_SOURCE_NOT_FOUND");
    assertThat(response.issues().getFirst().summaryStatus().displayMessage())
      .isEqualTo("가벼운 요약 표시");
  }

  @Test
  void subIssueReadySummaryDoesNotRequireBackgroundKnowledge() {
    UUID issueId = UUID.randomUUID();
    UUID subIssueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T21:00:00+09:00");

    when(repository.findCountryByIso3("USA"))
      .thenReturn(Optional.of(new CountryRow(3L, "USA")));
    when(repository.findLatestDisplayablePipelineRunForCountry(3L))
      .thenReturn(Optional.of(new PipelineRunRow(33L, runAt)));
    when(repository.findTopIssues(3L, 33L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "미국 선거 제도 논쟁",
            "상위 요약",
            "상위 배경",
            BigDecimal.valueOf(89),
            "READY",
            PROMPT_VERSION,
            null,
            null,
            3,
            1
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(
        List.of(
          new SubIssueRow(
            subIssueId,
            issueId,
            "우편투표 세부 쟁점",
            "우편투표 절차와 검증 방식을 둘러싼 논쟁이 이어지고 있어요.",
            null,
            BigDecimal.valueOf(71),
            "READY",
            PROMPT_VERSION,
            null,
            null,
            2,
            1
          )
        )
      );
    when(repository.findIssueSummaryArticles(List.of(issueId))).thenReturn(List.of());
    when(repository.findSubIssueSummaryArticles(List.of(subIssueId)))
      .thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "USA",
      null,
      null
    );

    assertThat(response.issues().getFirst().subIssues()).hasSize(1);
    assertThat(
      response.issues().getFirst().subIssues().getFirst().summaryStatus().status()
    )
      .isEqualTo("READY");
    assertThat(response.issues().getFirst().subIssues().getFirst().background())
      .isNull();
  }

  @Test
  void pendingSummaryDoesNotExposeGeneratedFallbackText() {
    UUID issueId = UUID.randomUUID();
    UUID firstArticleId = UUID.randomUUID();
    UUID secondArticleId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T16:00:00+09:00");

    when(repository.findCountryByIso3("JPN"))
      .thenReturn(Optional.of(new CountryRow(4L, "JPN")));
    when(repository.findLatestDisplayablePipelineRunForCountry(4L))
      .thenReturn(Optional.of(new PipelineRunRow(22L, runAt)));
    when(repository.findTopIssues(4L, 22L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "인기 게임 '포피 플레이타임' 굿즈 신규 출시",
            null,
            null,
            BigDecimal.valueOf(80),
            "PENDING",
            null,
            null,
            null,
            2,
            0
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId)))
      .thenReturn(
        List.of(
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              firstArticleId,
              "『Poppy Playtime』アパレル第2弾が登場",
              "https://example.com/1",
              "야후재팬",
              runAt
            )
          ),
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              secondArticleId,
              "「生活が豊かになった」ニトリで人気の洗濯用品",
              "https://example.com/2",
              "야후재팬",
              runAt
            )
          )
        )
      );
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "JPN",
      null,
      null
    );

    String summary = response.issues().getFirst().summary();
    assertThat(summary).isEmpty();
    assertThat(summary).doesNotContain("『Poppy Playtime』");
    assertThat(summary).doesNotContain("ニトリ");
  }

  @Test
  void pendingSummaryDoesNotExposeArticleTitleFallback() {
    UUID issueId = UUID.randomUUID();
    UUID firstArticleId = UUID.randomUUID();
    UUID secondArticleId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T17:00:00+09:00");

    when(repository.findCountryByIso3("SAU"))
      .thenReturn(Optional.of(new CountryRow(5L, "SAU")));
    when(repository.findLatestDisplayablePipelineRunForCountry(5L))
      .thenReturn(Optional.of(new PipelineRunRow(23L, runAt)));
    when(repository.findTopIssues(5L, 23L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "사우디 에너지 시장 변화",
            null,
            null,
            BigDecimal.valueOf(75),
            "PENDING",
            null,
            null,
            null,
            2,
            0
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId)))
      .thenReturn(
        List.of(
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              firstArticleId,
              "국제 유가 상승세",
              "https://example.com/oil",
              "GNews",
              runAt
            )
          ),
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              secondArticleId,
              "원유 수요 확대 전망",
              "https://example.com/demand",
              "GNews",
              runAt
            )
          )
        )
      );
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "SAU",
      null,
      null
    );

    String summary = response.issues().getFirst().summary();
    assertThat(summary).isEmpty();
    assertThat(summary).doesNotContain("국제 유가 상승세");
    assertThat(summary).doesNotContain("원유 수요 확대 전망");
  }

  @Test
  void pendingSummaryDoesNotExposePendingArticleTitleTranslationPlaceholder() {
    UUID issueId = UUID.randomUUID();
    UUID pendingArticleId = UUID.randomUUID();
    UUID translatedArticleId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T18:00:00+09:00");

    when(repository.findCountryByIso3("JPN"))
      .thenReturn(Optional.of(new CountryRow(4L, "JPN")));
    when(repository.findLatestDisplayablePipelineRunForCountry(4L))
      .thenReturn(Optional.of(new PipelineRunRow(24L, runAt)));
    when(repository.findTopIssues(4L, 24L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "스바루 크로스트렉 최신 사양",
            null,
            null,
            BigDecimal.valueOf(75),
            "PENDING",
            null,
            null,
            null,
            2,
            0
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId)))
      .thenReturn(
        List.of(
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              pendingArticleId,
              "제목 번역 준비 중입니다.",
              "https://example.com/pending",
              "야후재팬",
              runAt
            )
          ),
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              translatedArticleId,
              "혼다 전동 어시스트 자전거 시스템 확대",
              "https://example.com/translated",
              "야후재팬",
              runAt
            )
          )
        )
      );
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "JPN",
      null,
      null
    );

    String summary = response.issues().getFirst().summary();
    assertThat(summary).isEmpty();
    assertThat(summary).doesNotContain("혼다 전동 어시스트 자전거 시스템 확대");
    assertThat(summary).doesNotContain("제목 번역 준비 중입니다.");
  }

  @Test
  void summaryArticlesExposeTitleTranslationStatusAndSafeDisplayTitle() {
    UUID issueId = UUID.randomUUID();
    OffsetDateTime runAt = OffsetDateTime.parse("2026-05-12T19:00:00+09:00");

    when(repository.findCountryByIso3("JPN"))
      .thenReturn(Optional.of(new CountryRow(4L, "JPN")));
    when(repository.findLatestDisplayablePipelineRunForCountry(4L))
      .thenReturn(Optional.of(new PipelineRunRow(25L, runAt)));
    when(repository.findTopIssues(4L, 25L, PROMPT_VERSION))
      .thenReturn(
        List.of(
          new IssueRow(
            issueId,
            "일본 전기차 시장 변화",
            "일본 전기차 시장의 신차 출시와 판매 흐름이 함께 다뤄지고 있어요.",
            "일본 자동차 산업의 전동화 전환이 배경입니다.",
            BigDecimal.valueOf(88),
            "READY",
            PROMPT_VERSION,
            null,
            null,
            4,
            4
          )
        )
      );
    when(repository.findSubIssues(List.of(issueId), PROMPT_VERSION))
      .thenReturn(List.of());
    when(repository.findIssueSummaryArticles(List.of(issueId)))
      .thenReturn(
        List.of(
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              UUID.randomUUID(),
              "日産、新型EVを発表",
              "닛산, 신형 전기차 발표",
              "ja",
              "COMPLETED",
              "https://example.com/ready",
              "야후재팬",
              runAt
            )
          ),
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              UUID.randomUUID(),
              "トヨタ販売店で予約開始",
              null,
              "ja",
              "PENDING",
              "https://example.com/pending",
              "야후재팬",
              runAt
            )
          ),
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              UUID.randomUUID(),
              "ホンダの翻訳失敗ケース",
              null,
              "ja",
              "FAILED",
              "https://example.com/failed",
              "야후재팬",
              runAt
            )
          ),
          new IssueArticleRow(
            issueId,
            new ArticleRow(
              UUID.randomUUID(),
              "한국어 원문 기사",
              null,
              "ko",
              "SKIPPED",
              "https://example.com/skipped",
              "테스트신문",
              runAt
            )
          )
        )
      );
    when(repository.findSubIssueSummaryArticles(List.of())).thenReturn(List.of());

    CountryIssueFeedResponse response = service.getCountryIssueFeed(
      "JPN",
      null,
      null
    );

    assertThat(response.issues().getFirst().summaryArticles())
      .extracting(article -> article.titleStatus().status())
      .containsExactly("READY", "PENDING", "FAILED", "SKIPPED");
    assertThat(response.issues().getFirst().summaryArticles())
      .extracting(article -> article.title())
      .containsExactly(
        "닛산, 신형 전기차 발표",
        "제목 번역 준비 중입니다.",
        "ホンダの翻訳失敗ケース",
        "한국어 원문 기사"
      );
    assertThat(
      response
        .issues()
        .getFirst()
        .summaryArticles()
        .get(1)
        .titleStatus()
        .displayMessage()
    )
      .isEqualTo("번역 준비 중");
  }
}
