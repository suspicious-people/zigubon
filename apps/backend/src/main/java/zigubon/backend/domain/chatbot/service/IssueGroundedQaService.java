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
  private static final String SUMMARY_NOT_READY_MESSAGE = "요약 정보가 아직 준비되지 않았습니다.";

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
      MatchedIssue matchedBySubIssueId = issues
        .stream()
        .flatMap(issue ->
          safeSubIssues(issue)
            .stream()
            .filter(subIssue -> subIssue.id().equals(request.subIssueId()))
            .map(subIssue -> new MatchedIssue(issue, subIssue, 1000))
        )
        .findFirst()
        .orElse(null);
      if (matchedBySubIssueId != null) {
        return matchedBySubIssueId;
      }
    }

    if (request.subIssueTitle() != null) {
      MatchedIssue matchedBySubIssueTitle = issues
        .stream()
        .flatMap(issue ->
          safeSubIssues(issue)
            .stream()
            .filter(subIssue -> sameNormalized(subIssue.title(), request.subIssueTitle()))
            .map(subIssue -> new MatchedIssue(issue, subIssue, 900))
        )
        .findFirst()
        .orElse(null);
      if (matchedBySubIssueTitle != null) {
        return matchedBySubIssueTitle;
      }
    }

    if (request.issueId() != null) {
      MatchedIssue matchedByIssueId = issues
        .stream()
        .filter(issue -> issue.id().equals(request.issueId()))
        .map(issue -> new MatchedIssue(issue, null, 1000))
        .findFirst()
        .orElse(null);
      if (matchedByIssueId != null) {
        return matchedByIssueId;
      }
    }

    if (request.issueTitle() != null) {
      MatchedIssue matchedByIssueTitle = issues
        .stream()
        .filter(issue -> sameNormalized(issue.title(), request.issueTitle()))
        .map(issue -> new MatchedIssue(issue, null, 900))
        .findFirst()
        .orElse(null);
      if (matchedByIssueTitle != null) {
        return matchedByIssueTitle;
      }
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
          safeSubIssues(issue)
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
      !safeSources(matched.subIssue().summaryArticles()).isEmpty()
    ) {
      return safeSources(matched.subIssue().summaryArticles());
    }

    return safeSources(matched.issue().summaryArticles());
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
    String focus = resolveQuestionFocus(question);
    String answerBody = buildFocusedAnswerBody(focus, subjectTitle, matched);
    String sourceSummary = sources
      .stream()
      .limit(3)
      .map(source ->
        "- %s (%s)%s".formatted(
            source.title(),
            source.sourceName() == null ? "출처 미상" : source.sourceName(),
            source.url() == null ? "" : "\n  " + source.url()
          )
      )
      .reduce((left, right) -> left + "\n" + right)
      .orElse("- 연결된 근거 기사가 없습니다.");

    return """
      %s 기준 "%s" 이슈에 대해 %s 중심으로 답변드릴게요.

      %s

      근거:
      %s
      """.formatted(
        countryCode,
        subjectTitle,
        focus,
        answerBody,
        sourceSummary
      ).trim();
  }

  private String buildFocusedAnswerBody(
    String focus,
    String subjectTitle,
    MatchedIssue matched
  ) {
    String summary = matched.subIssue() == null
      ? matched.issue().summary()
      : matched.subIssue().summary();
    String background = matched.subIssue() == null
      ? matched.issue().background()
      : matched.subIssue().background();

    if ("중요한 이유".equals(focus)) {
      return buildImportanceAnswer(subjectTitle, summary, background);
    }
    if ("영향".equals(focus)) {
      return buildImpactAnswer(summary, background);
    }
    if ("전망".equals(focus)) {
      return buildOutlookAnswer(summary, background);
    }

    return joinAvailableText(
      SUMMARY_NOT_READY_MESSAGE,
      summary,
      background
    );
  }

  private String buildImportanceAnswer(
    String subjectTitle,
    String summary,
    String background
  ) {
    String importanceReason = resolveImportanceReason(
      subjectTitle,
      summary,
      background
    );
    String currentSituation = summary == null || summary.isBlank()
      ? "현재 상황 요약은 아직 준비되지 않았습니다."
      : summary;
    String keyPoint = background == null || background.isBlank()
      ? importanceReason
      : background;

    return """
      이 이슈가 중요한 이유는 %s

      현재 상황: %s

      중요한 지점: %s

      봐야 할 것: 이 흐름이 실제 지표, 시장 반응, 정책 판단으로 이어지는지 확인해야 합니다.
      """.formatted(importanceReason, currentSituation, keyPoint).trim();
  }

  private String buildImpactAnswer(String summary, String background) {
    return """
      영향은 크게 현재 상황과 파급 경로를 함께 봐야 합니다.

      현재 상황: %s

      파급 경로: %s
      """.formatted(
        defaultText(summary, SUMMARY_NOT_READY_MESSAGE),
        defaultText(background, "구체적인 영향 경로는 아직 정리되지 않았습니다.")
      ).trim();
  }

  private String buildOutlookAnswer(String summary, String background) {
    return """
      앞으로는 이 이슈가 일시적인 흐름인지, 실제 지표와 정책 변화로 이어지는지가 중요합니다.

      현재 상황: %s

      관찰 포인트: %s
      """.formatted(
        defaultText(summary, SUMMARY_NOT_READY_MESSAGE),
        defaultText(background, "추가로 확인할 배경 정보는 아직 준비되지 않았습니다.")
      ).trim();
  }

  private String resolveImportanceReason(
    String subjectTitle,
    String summary,
    String background
  ) {
    String normalizedText = normalizeForMatch(
      "%s %s %s".formatted(subjectTitle, summary, background)
    );

    if (containsAny(normalizedText, "수출", "반도체", "무역")) {
      return "한국 경제의 핵심 지표인 수출, 기업 실적, 성장 기대에 바로 연결되기 때문입니다.";
    }
    if (containsAny(normalizedText, "금리", "물가", "환율", "가계부채")) {
      return "금리, 물가, 환율처럼 생활비와 금융시장에 직접 닿는 지표를 흔들 수 있기 때문입니다.";
    }
    if (containsAny(normalizedText, "유가", "호르무즈", "선박", "에너지", "물류")) {
      return "에너지 가격, 수입 물류, 물가 부담처럼 한국 경제의 비용 구조에 직접 영향을 줄 수 있기 때문입니다.";
    }
    if (containsAny(normalizedText, "선거", "특검", "정책")) {
      return "정책 방향과 정치적 불확실성을 바꿔 시장과 생활 정책에 영향을 줄 수 있기 때문입니다.";
    }
    if (containsAny(normalizedText, "아동", "청소년", "교육", "학습")) {
      return "교육 부담, 가계 지출, 아동 복지처럼 생활에 가까운 사회 문제와 연결되기 때문입니다.";
    }

    return "국가 지표, 시장 반응, 정책 판단에 연결될 수 있는 신호이기 때문입니다.";
  }

  private boolean containsAny(String value, String... keywords) {
    for (String keyword : keywords) {
      if (value.contains(keyword)) {
        return true;
      }
    }

    return false;
  }

  private String joinAvailableText(String fallback, String... values) {
    String joined = java.util.Arrays.stream(values)
      .filter(value -> value != null && !value.isBlank())
      .reduce((left, right) -> left + "\n\n" + right)
      .orElse("");

    return joined.isBlank() ? fallback : joined;
  }

  private String defaultText(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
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

  private boolean sameNormalized(String left, String right) {
    String normalizedLeft = normalizeForMatch(left);
    String normalizedRight = normalizeForMatch(right);

    return (
      !normalizedLeft.isBlank() &&
      !normalizedRight.isBlank() &&
      normalizedLeft.equals(normalizedRight)
    );
  }

  private String resolveQuestionFocus(String question) {
    String normalizedQuestion = normalizeForMatch(question);
    if (
      normalizedQuestion.contains("중요") ||
      normalizedQuestion.contains("의미") ||
      normalizedQuestion.contains("시사점") ||
      normalizedQuestion.contains("핵심")
    ) {
      return "중요한 이유";
    }
    if (normalizedQuestion.contains("영향")) {
      return "영향";
    }
    if (
      normalizedQuestion.contains("전망") ||
      normalizedQuestion.contains("앞으로")
    ) {
      return "전망";
    }
    if (
      normalizedQuestion.contains("왜") ||
      normalizedQuestion.contains("원인") ||
      normalizedQuestion.contains("이유")
    ) {
      return "원인과 배경";
    }
    if (
      normalizedQuestion.contains("차이") ||
      normalizedQuestion.contains("비교")
    ) {
      return "비교 포인트";
    }

    return "배경";
  }

  private List<SubIssueFeedItemResponse> safeSubIssues(
    IssueFeedItemResponse issue
  ) {
    return issue.subIssues() == null ? List.of() : issue.subIssues();
  }

  private List<ArticleSummaryResponse> safeSources(
    List<ArticleSummaryResponse> sources
  ) {
    return sources == null ? List.of() : sources;
  }

  private record MatchedIssue(
    IssueFeedItemResponse issue,
    SubIssueFeedItemResponse subIssue,
    int score
  ) {}
}
