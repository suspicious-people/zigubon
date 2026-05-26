package zigubon.backend.domain.chatbot.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryPerspectiveRequest;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryPerspectiveResponse;
import zigubon.backend.domain.ai.dto.response.AiIssueRelatedVideosResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.chatbot.dto.request.ChatbotIssueQaRequest;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueQaResponse;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueRelatedVideosResponse;
import zigubon.backend.domain.chatbot.repository.IssueCountryPerspectiveCacheRepository;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryPerspectiveSearchCountryResponse;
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
  private final IssueCountryPerspectiveCacheRepository issueCountryPerspectiveCacheRepository =
    Mockito.mock(IssueCountryPerspectiveCacheRepository.class);
  private final IssueGroundedQaService service = new IssueGroundedQaService(
    countryIssueFeedService,
    aiGatewayService,
    issueCountryPerspectiveCacheRepository
  );

  IssueGroundedQaServiceTest() {
    when(aiGatewayService.findIssueRelatedVideos(any(), any(), any(), any())).thenReturn(
      AiIssueRelatedVideosResponse.empty()
    );
    when(issueCountryPerspectiveCacheRepository.find(any(), any())).thenReturn(
      Optional.empty()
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
      List.of(),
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
    assertThat(response.relatedVideos()).isEmpty();
    verify(aiGatewayService, never()).findIssueRelatedVideos(any(), any(), any(), any());
  }

  @Test
  void fetchesRelatedVideosOnlyThroughRelatedVideoPath() {
    ArticleSummaryResponse source = new ArticleSummaryResponse(
      "article-1",
      "코스피 상승 전환",
      "https://example.com/kospi",
      "Example News",
      OffsetDateTime.parse("2026-05-01T00:00:00Z")
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      "real-issue-id",
      "코스피 장중 상승 전환",
      "코스피가 장중 상승 전환했습니다.",
      "유가와 수출 변수가 시장 흐름에 영향을 주고 있습니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(),
      List.of(source),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("KOR", null, null)).thenReturn(
      new CountryIssueFeedResponse("KOR", null, List.of(issue))
    );
    when(aiGatewayService.findIssueRelatedVideos(any(), any(), any(), any())).thenReturn(
      new AiIssueRelatedVideosResponse(
        List.of(
          new AiIssueRelatedVideosResponse.Video(
            "video-1",
            "코스피 상승 전환 뉴스",
            "YTN",
            "코스피 관련 뉴스",
            "2026-05-01T00:00:00Z",
            "https://example.com/thumb.jpg",
            "https://youtu.be/video-1",
            "https://www.youtube.com/embed/video-1",
            0.9,
            "이슈 제목과 관련된 영상"
          )
        ),
        "youtube-llm-filter-v1",
        "코스피 장중 상승 전환"
      )
    );

    ChatbotIssueRelatedVideosResponse response = service.findIssueRelatedVideos(
      new ChatbotIssueQaRequest(
        "KOR",
        "screen-issue-id",
        issue.title(),
        null,
        null,
        "관련 영상 보여줘",
        null,
        null
      )
    );

    assertThat(response.issueId()).isEqualTo("real-issue-id");
    assertThat(response.relatedVideos()).hasSize(1);
    assertThat(response.relatedVideos().get(0).videoId()).isEqualTo("video-1");
    assertThat(response.relatedVideos().get(0).title()).isEqualTo(
      "코스피 상승 전환 뉴스"
    );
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
      List.of(),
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
      List.of(),
      List.of(subIssueSource)
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      "real-issue-id",
      "국채 수급 불안",
      "상위 이슈 요약",
      "상위 이슈 배경",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(),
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

  @Test
  void routesCountryPerspectiveQuestionToAiGateway() {
    UUID issueId = UUID.fromString("856ebf18-c6e9-4ce8-82cd-e1475505b64b");
    ArticleSummaryResponse source = new ArticleSummaryResponse(
      "article-1",
      "삼성전자 투자 심리 변화",
      "https://example.com/samsung",
      "Example News",
      OffsetDateTime.parse("2026-05-01T00:00:00Z")
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      issueId.toString(),
      "개인 빚투 늘어 삼성전자 투자",
      "개인투자자의 삼성전자 매수가 늘고 있습니다.",
      "삼성전자는 글로벌 반도체 공급망과 연결돼 있습니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(),
      List.of(source),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("KOR", null, null)).thenReturn(
      new CountryIssueFeedResponse("KOR", null, List.of(issue))
    );
    when(
      aiGatewayService.answerIssueCountryPerspective(any(), any(), any(), any())
    ).thenReturn(
      new AiIssueCountryPerspectiveResponse(
        "미국에서는 AI 반도체 공급망과 삼성의 투자 여력을 함께 봅니다.",
        "미국에서는 AI 반도체 공급망과 삼성의 투자 여력을 함께 봅니다.",
        List.of(
          new AiIssueCountryPerspectiveResponse.Source(
            "US chip supply chain",
            "미국 반도체 공급망",
            "https://example.com/us-chip",
            "Example",
            null,
            "US chip supply chain context"
          )
        ),
        "brave-search-country-perspective-v6",
        "삼성전자 미국 반응"
      )
    );

    ChatbotIssueQaResponse response = service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "KOR",
        "screen-issue-id",
        issue.title(),
        null,
        null,
        "USA",
        "미국",
        "이 이슈를 미국에서는 어떻게 보는지 궁금해",
        null,
        null
      )
    );

    assertThat(response.answer()).contains("AI 반도체 공급망");
    assertThat(response.sources()).hasSize(1);
    assertThat(response.sources().get(0).title()).isEqualTo("미국 반도체 공급망");
    assertThat(response.sources().get(0).url()).isEqualTo("https://example.com/us-chip");
    assertThat(response.source()).isEqualTo("brave-search-country-perspective-v6");
    verify(aiGatewayService).answerIssueCountryPerspective(any(), any(), any(), any());
    verify(issueCountryPerspectiveCacheRepository).upsert(
      any(),
      any(),
      any(),
      any()
    );
  }

  @Test
  void routesNewPerspectiveCatalogCountryByNameWhenQuestionContainsIssueCountry() {
    UUID issueId = UUID.fromString("44444444-4444-4444-4444-444444444444");
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      issueId.toString(),
      "일본 추가경정예산 검토",
      "일본 정부가 추가경정예산을 검토하고 있습니다.",
      "예산안은 일본 국내 정책과 관련됩니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(),
      List.of(),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("JPN", null, null)).thenReturn(
      new CountryIssueFeedResponse("JPN", null, List.of(issue))
    );
    when(countryIssueFeedService.getPerspectiveSearchCountries()).thenReturn(
      List.of(
        new CountryPerspectiveSearchCountryResponse(
          "JPN",
          "JP",
          "일본",
          "Japan",
          "jp",
          "JP"
        ),
        new CountryPerspectiveSearchCountryResponse(
          "CHL",
          "CL",
          "칠레",
          "Chile",
          "es",
          "CL"
        )
      )
    );
    when(
      aiGatewayService.answerIssueCountryPerspective(any(), any(), any(), any())
    ).thenReturn(
      new AiIssueCountryPerspectiveResponse(
        "칠레에서는 재정 운용 관점에서 봅니다.",
        "칠레에서는 재정 운용 관점에서 봅니다.",
        List.of(),
        "brave-search-country-perspective-v6",
        "Chile view on Japan budget"
      )
    );

    service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "JPN",
        "screen-issue-id",
        issue.title(),
        null,
        null,
        "JPN",
        "칠레",
        "일본 추가경정예산 검토에 대해 칠레에서는 어떻게 보는지 궁금해",
        null,
        null
      )
    );

    ArgumentCaptor<AiIssueCountryPerspectiveRequest> payloadCaptor =
      ArgumentCaptor.forClass(AiIssueCountryPerspectiveRequest.class);
    verify(aiGatewayService).answerIssueCountryPerspective(
      payloadCaptor.capture(),
      any(),
      any(),
      any()
    );

    assertThat(payloadCaptor.getValue().targetCountry().code()).isEqualTo("CHL");
    assertThat(payloadCaptor.getValue().targetCountry().name()).isEqualTo("칠레");
  }

  @Test
  void returnsCachedCountryPerspectiveWithoutCallingAiGateway() {
    UUID issueId = UUID.fromString("11111111-1111-1111-1111-111111111111");
    ArticleSummaryResponse source = new ArticleSummaryResponse(
      "article-1",
      "삼성전자 투자 심리 변화",
      "https://example.com/samsung",
      "Example News",
      OffsetDateTime.parse("2026-05-01T00:00:00Z")
    );
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      issueId.toString(),
      "개인 빚투 늘어 삼성전자 투자",
      "개인투자자의 삼성전자 매수가 늘고 있습니다.",
      "삼성전자는 글로벌 반도체 공급망과 연결돼 있습니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(),
      List.of(source),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("KOR", null, null)).thenReturn(
      new CountryIssueFeedResponse("KOR", null, List.of(issue))
    );
    when(issueCountryPerspectiveCacheRepository.find(issueId, "USA")).thenReturn(
      Optional.of(
        new IssueCountryPerspectiveCacheRepository.CachedPerspective(
          issueId,
          "USA",
          "미국",
          "캐시된 미국 반응입니다.",
          "캐시된 미국 반응입니다.",
          List.of(
            new AiIssueCountryPerspectiveResponse.AnswerSection(
              "CONCLUSION",
              "결론",
              "캐시된 미국 반응입니다."
            )
          ),
          List.of(
            new AiIssueCountryPerspectiveResponse.Source(
              "Cached source",
              "https://example.com/cached",
              "Example",
              null,
              "Cached snippet"
            )
          ),
          "brave-search-country-perspective-v6",
          "cached query"
        )
      )
    );

    ChatbotIssueQaResponse response = service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "KOR",
        "screen-issue-id",
        issue.title(),
        null,
        null,
        "USA",
        "미국",
        "이 이슈를 미국에서는 어떻게 보는지 궁금해",
        null,
        null
      )
    );

    assertThat(response.answer()).isEqualTo("캐시된 미국 반응입니다.");
    assertThat(response.sources()).hasSize(1);
    assertThat(response.source()).isEqualTo("brave-search-country-perspective-v6");
    verify(aiGatewayService, never()).answerIssueCountryPerspective(
      any(),
      any(),
      any(),
      any()
    );
  }

  @Test
  void ignoresOldCountryPerspectiveCacheVersion() {
    UUID issueId = UUID.fromString("22222222-2222-2222-2222-222222222222");
    IssueFeedItemResponse issue = new IssueFeedItemResponse(
      issueId.toString(),
      "알힐랄 신임 단장, 감독 유지 이유 공개",
      "알힐랄 단장이 감독 유지 이유를 설명했습니다.",
      "사우디 프로축구 구단 운영 이슈입니다.",
      readySummaryStatus(),
      BigDecimal.TEN,
      List.of(),
      List.of(),
      List.of()
    );
    when(countryIssueFeedService.getCountryIssueFeed("SAU", null, null)).thenReturn(
      new CountryIssueFeedResponse("SAU", null, List.of(issue))
    );
    when(issueCountryPerspectiveCacheRepository.find(issueId, "USA")).thenReturn(
      Optional.of(
        new IssueCountryPerspectiveCacheRepository.CachedPerspective(
          issueId,
          "USA",
          "미국",
          "오래된 캐시 답변입니다.",
          "오래된 캐시 답변입니다.",
          List.of(),
          List.of(),
          "brave-search-country-perspective-v1",
          "old query"
        )
      )
    );
    when(
      aiGatewayService.answerIssueCountryPerspective(any(), any(), any(), any())
    ).thenReturn(
      new AiIssueCountryPerspectiveResponse(
        "새로 생성한 답변입니다.",
        "새로 생성한 답변입니다.",
        List.of(),
        "brave-search-country-perspective-v6",
        "new query"
      )
    );

    ChatbotIssueQaResponse response = service.answerIssueQuestion(
      new ChatbotIssueQaRequest(
        "SAU",
        "screen-issue-id",
        issue.title(),
        null,
        null,
        "USA",
        "미국",
        "미국 반응 보기",
        null,
        null
      )
    );

    assertThat(response.answer()).isEqualTo("새로 생성한 답변입니다.");
    verify(aiGatewayService).answerIssueCountryPerspective(any(), any(), any(), any());
  }

  private IssueSummaryStatusResponse readySummaryStatus() {
    return new IssueSummaryStatusResponse("READY", null, null, 1, 1);
  }
}
