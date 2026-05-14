package zigubon.backend.domain.chatbot.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import zigubon.backend.domain.ai.dto.response.AiIssueRelatedVideosResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.chatbot.dto.request.ChatbotIssueQaRequest;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueQaResponse;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.dto.response.IssueFeedItemResponse;
import zigubon.backend.domain.issue.dto.response.IssueSummaryStatusResponse;
import zigubon.backend.domain.issue.dto.response.SubIssueFeedItemResponse;
import zigubon.backend.domain.issue.service.CountryIssueFeedService;

class IssueGroundedQaServiceTest {

  private final CountryIssueFeedService countryIssueFeedService = Mockito.mock(
    CountryIssueFeedService.class
  );
  private final AiGatewayService aiGatewayService = Mockito.mock(AiGatewayService.class);
  private final IssueGroundedQaService service = new IssueGroundedQaService(
    countryIssueFeedService,
    aiGatewayService
  );

  IssueGroundedQaServiceTest() {
    when(aiGatewayService.findIssueRelatedVideos(any(), any(), any(), any())).thenReturn(
      AiIssueRelatedVideosResponse.empty()
    );
  }

  @Test
  void matchesIssueByTitleWhenScreenIssueIdDoesNotExistInFeed() {
    ArticleSummaryResponse source = new ArticleSummaryResponse(
      "article-1",
      "미 국채 입찰 수요 둔화",
      "https://example.com/treasury",
      "Example News",
      OffsetDateTime.parse("2026-05-01T00:00:00Z")
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      "real-issue-id",
      "국채 수급 불안",
      "발행 물량 증가와 장기물 수요 약화가 금리 변동성을 키우고 있습니다.",
      "미국 재정 적자와 장기채 발행 확대가 수급 부담을 키우고 있습니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(source),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("USA", null, null)).thenReturn(
      new CountryIssueFeedResponse("USA", null, List.of(issue))
    );

    ChatbotIssueQaResponse response = service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "USA",
        "USA-issue-3",
        "국채 수급 불안",
        null,
        null,
        "왜 국채 수급이 불안해?",
        null,
        null
      )
    );

    assertThat(response.issueId()).isEqualTo("real-issue-id");
    assertThat(response.answer()).contains("원인과 배경");
    assertThat(response.answer()).contains("https://example.com/treasury");
    assertThat(response.sources()).containsExactly(source);
  }

  @Test
  void answersImportanceQuestionWithImportanceFocusedBody() {
    ArticleSummaryResponse source = new ArticleSummaryResponse(
      "article-1",
      "반도체 수출 급증",
      "https://example.com/export",
      "Example News",
      OffsetDateTime.parse("2026-05-01T00:00:00Z")
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      "real-issue-id",
      "반도체·IT 수출 급증과 수출 3000억 달러 조기 돌파",
      "4월 한국 수출이 반도체와 IT 품목 호조를 바탕으로 큰 폭으로 늘었습니다.",
      "AI 서버 투자와 메모리 수요 확대가 한국 수출 지표를 끌어올리고 있습니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(source),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("KOR", null, null)).thenReturn(
      new CountryIssueFeedResponse("KOR", null, List.of(issue))
    );

    ChatbotIssueQaResponse response = service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "KOR",
        "screen-issue-id",
        issue.title(),
        null,
        null,
        "이 이슈 왜 중요해?",
        null,
        null
      )
    );

    assertThat(response.answer()).contains("중요한 이유");
    assertThat(response.answer()).contains("현재 상황");
    assertThat(response.answer()).contains("봐야 할 것");
    assertThat(response.answer()).contains("AI 서버 투자와 메모리 수요 확대");
    assertThat(response.answer()).doesNotContain("원인과 배경 중심");
  }

  @Test
  void prefersSelectedSubIssueTitleAndSubIssueSources() {
    ArticleSummaryResponse issueSource = new ArticleSummaryResponse(
      "article-issue",
      "상위 이슈 기사",
      "https://example.com/issue",
      "Issue News",
      null
    );
    ArticleSummaryResponse subIssueSource = new ArticleSummaryResponse(
      "article-sub",
      "파급 효과 분석",
      "https://example.com/sub-issue",
      "Sub News",
      null
    );
    SubIssueFeedItemResponse subIssue = new SubIssueFeedItemResponse(
      "real-sub-issue-id",
      "파급 효과",
      "금리 상승은 주택, 환율, 신흥국 자금 흐름에 연쇄 영향을 줄 수 있습니다.",
      "국채 금리 변동은 글로벌 자금 조달 비용과 위험 선호에 영향을 줍니다.",
      readySummaryStatus(),
      BigDecimal.ONE,
      List.of(subIssueSource)
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      "real-issue-id",
      "국채 수급 불안",
      "상위 이슈 요약",
      "상위 이슈 배경",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(issueSource),
      List.of(subIssue)
    );
    when(countryIssueFeedService.getCountryIssueFeed("USA", null, null)).thenReturn(
      new CountryIssueFeedResponse("USA", null, List.of(issue))
    );

    ChatbotIssueQaResponse response = service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "USA",
        "USA-issue-3",
        "국채 수급 불안",
        "USA-issue-3-sub-2",
        "파급 효과",
        "한국에는 어떤 영향이 있어?",
        null,
        null
      )
    );

    assertThat(response.subIssueId()).isEqualTo("real-sub-issue-id");
    assertThat(response.answer()).contains("영향");
    assertThat(response.sources()).containsExactly(subIssueSource);
  }

  private IssueSummaryStatusResponse readySummaryStatus() {
    return new IssueSummaryStatusResponse("READY", null, null, 1, 1);
  }
}
