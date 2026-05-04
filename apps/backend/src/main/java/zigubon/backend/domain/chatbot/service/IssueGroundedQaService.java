package zigubon.backend.domain.chatbot.service;

import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import zigubon.backend.domain.chatbot.dto.request.ChatbotIssueQaRequest;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueQaResponse;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.dto.response.IssueFeedItemResponse;
import zigubon.backend.domain.issue.dto.response.SubIssueFeedItemResponse;
import zigubon.backend.domain.issue.exception.IssueFeedErrorCode;
import zigubon.backend.domain.issue.service.CountryIssueFeedService;
import zigubon.backend.global.exception.BusinessException;

@Service
public class IssueGroundedQaService {

  private static final String RESPONSE_SOURCE = "issue-feed-grounded-v1";

  private final CountryIssueFeedService countryIssueFeedService;

  public IssueGroundedQaService(CountryIssueFeedService countryIssueFeedService) {
    this.countryIssueFeedService = countryIssueFeedService;
  }

  public ChatbotIssueQaResponse answerIssueQuestion(ChatbotIssueQaRequest request) {
    if (request.countryCode() == null) {
      throw new BusinessException(IssueFeedErrorCode.COUNTRY_NOT_FOUND);
    }

    CountryIssueFeedResponse feed = countryIssueFeedService.getCountryIssueFeed(
      request.countryCode(),
      request.pipelineRunId(),
      request.asOf()
    );
    MatchedIssue matched = resolveMatchedIssue(feed.issues(), request);
    List<ArticleSummaryResponse> sources = resolveSources(matched);

    return new ChatbotIssueQaResponse(
      feed.countryCode(),
      matched.issue().id(),
      matched.issue().title(),
      matched.subIssue() == null ? null : matched.subIssue().id(),
      matched.subIssue() == null ? null : matched.subIssue().title(),
      buildAnswer(feed.countryCode(), request.question(), matched, sources),
      sources,
      RESPONSE_SOURCE
    );
  }

  private MatchedIssue resolveMatchedIssue(
    List<IssueFeedItemResponse> issues,
    ChatbotIssueQaRequest request
  ) {
    if (request.subIssueId() != null) {
      return issues
        .stream()
        .flatMap(issue ->
          issue
            .subIssues()
            .stream()
            .filter(subIssue -> subIssue.id().equals(request.subIssueId()))
            .map(subIssue -> new MatchedIssue(issue, subIssue, 1000))
        )
        .findFirst()
        .orElseThrow(() -> new BusinessException(IssueFeedErrorCode.ISSUE_NOT_FOUND));
    }

    if (request.issueId() != null) {
      return issues
        .stream()
        .filter(issue -> issue.id().equals(request.issueId()))
        .map(issue -> new MatchedIssue(issue, null, 1000))
        .findFirst()
        .orElseThrow(() -> new BusinessException(IssueFeedErrorCode.ISSUE_NOT_FOUND));
    }

    String normalizedQuestion = normalizeForMatch(request.question());
    if (normalizedQuestion.isBlank()) {
      throw new BusinessException(IssueFeedErrorCode.ISSUE_NOT_FOUND);
    }

    return issues
      .stream()
      .flatMap(issue ->
        java.util.stream.Stream.concat(
          java.util.stream.Stream.of(
            new MatchedIssue(
              issue,
              null,
              score(normalizedQuestion, issue.title(), issue.summary())
            )
          ),
          issue
            .subIssues()
            .stream()
            .map(subIssue ->
              new MatchedIssue(
                issue,
                subIssue,
                score(normalizedQuestion, subIssue.title(), subIssue.summary())
              )
            )
        )
      )
      .filter(candidate -> candidate.score() > 0)
      .max(Comparator.comparingInt(MatchedIssue::score))
      .orElseThrow(() -> new BusinessException(IssueFeedErrorCode.ISSUE_NOT_FOUND));
  }

  private List<ArticleSummaryResponse> resolveSources(MatchedIssue matched) {
    if (
      matched.subIssue() != null &&
      matched.subIssue().summaryArticles() != null &&
      !matched.subIssue().summaryArticles().isEmpty()
    ) {
      return matched.subIssue().summaryArticles();
    }

    return matched.issue().summaryArticles() == null
      ? List.of()
      : matched.issue().summaryArticles();
  }

  private String buildAnswer(
    String countryCode,
    String question,
    MatchedIssue matched,
    List<ArticleSummaryResponse> sources
  ) {
    String subjectTitle = matched.subIssue() == null
      ? matched.issue().title()
      : matched.subIssue().title();
    String summary = matched.subIssue() == null
      ? matched.issue().summary()
      : matched.subIssue().summary();
    String sourceSummary = sources
      .stream()
      .limit(3)
      .map(source -> "- %s (%s)".formatted(source.title(), source.sourceName()))
      .reduce((left, right) -> left + "\n" + right)
      .orElse("- 연결된 근거 기사가 없습니다.");

    return """
      %s 기준 "%s" 이슈에 대해 확인한 내용입니다.

      %s

      질문: %s

      근거:
      %s
      """.formatted(
        countryCode,
        subjectTitle,
        summary == null ? "요약 정보가 아직 준비되지 않았습니다." : summary,
        question == null ? "상세 설명" : question,
        sourceSummary
      ).trim();
  }

  private int score(String normalizedQuestion, String title, String summary) {
    String normalizedTitle = normalizeForMatch(title);
    String normalizedSummary = normalizeForMatch(summary);
    int score = 0;

    if (!normalizedTitle.isBlank() && normalizedQuestion.contains(normalizedTitle)) {
      score += normalizedTitle.length() * 3;
    }

    for (String token : normalizedQuestion.split("\\s+")) {
      if (token.length() < 2) {
        continue;
      }
      if (normalizedTitle.contains(token)) {
        score += token.length() * 2;
      }
      if (normalizedSummary.contains(token)) {
        score += token.length();
      }
    }

    return score;
  }

  private String normalizeForMatch(String value) {
    if (value == null) {
      return "";
    }

    return value.toLowerCase().replaceAll("[^0-9a-z가-힣]+", " ").trim();
  }

  private record MatchedIssue(
    IssueFeedItemResponse issue,
    SubIssueFeedItemResponse subIssue,
    int score
  ) {}
}
