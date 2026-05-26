package zigubon.backend.domain.chatbot.service;

import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryPerspectiveRequest;
import zigubon.backend.domain.ai.dto.request.AiIssueRelatedVideosRequest;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryPerspectiveResponse;
import zigubon.backend.domain.ai.dto.response.AiIssueRelatedVideosResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.chatbot.dto.request.ChatbotIssueQaRequest;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueQaResponse;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueRelatedVideosResponse;
import zigubon.backend.domain.chatbot.dto.response.ChatbotRelatedVideoResponse;
import zigubon.backend.domain.chatbot.repository.IssueCountryPerspectiveCacheRepository;
import zigubon.backend.domain.issue.dto.response.ArticleSummaryResponse;
import zigubon.backend.domain.issue.dto.response.CountryPerspectiveSearchCountryResponse;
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
  private static final String COUNTRY_PERSPECTIVE_SOURCE =
    "brave-search-country-perspective-v6";
  private static final Map<String, TargetCountry> TARGET_COUNTRIES = Map.ofEntries(
    Map.entry("KOR", new TargetCountry("KOR", "대한민국")),
    Map.entry("USA", new TargetCountry("USA", "미국")),
    Map.entry("JPN", new TargetCountry("JPN", "일본")),
    Map.entry("SAU", new TargetCountry("SAU", "사우디아라비아")),
    Map.entry("CHN", new TargetCountry("CHN", "중국")),
    Map.entry("PRK", new TargetCountry("PRK", "북한")),
    Map.entry("RUS", new TargetCountry("RUS", "러시아")),
    Map.entry("IRN", new TargetCountry("IRN", "이란")),
    Map.entry("ISR", new TargetCountry("ISR", "이스라엘")),
    Map.entry("TWN", new TargetCountry("TWN", "대만")),
    Map.entry("NLD", new TargetCountry("NLD", "네덜란드")),
    Map.entry("DEU", new TargetCountry("DEU", "독일")),
    Map.entry("FRA", new TargetCountry("FRA", "프랑스")),
    Map.entry("GBR", new TargetCountry("GBR", "영국")),
    Map.entry("IND", new TargetCountry("IND", "인도")),
    Map.entry("VNM", new TargetCountry("VNM", "베트남"))
  );
  private static final Map<String, String> TARGET_COUNTRY_ALIASES = Map.ofEntries(
    Map.entry("한국", "KOR"),
    Map.entry("대한민국", "KOR"),
    Map.entry("미국", "USA"),
    Map.entry("일본", "JPN"),
    Map.entry("사우디", "SAU"),
    Map.entry("사우디아라비아", "SAU"),
    Map.entry("중국", "CHN"),
    Map.entry("북한", "PRK"),
    Map.entry("러시아", "RUS"),
    Map.entry("이란", "IRN"),
    Map.entry("이스라엘", "ISR"),
    Map.entry("대만", "TWN"),
    Map.entry("네덜란드", "NLD"),
    Map.entry("독일", "DEU"),
    Map.entry("프랑스", "FRA"),
    Map.entry("영국", "GBR"),
    Map.entry("인도", "IND"),
    Map.entry("베트남", "VNM")
  );

  private final CountryIssueFeedService countryIssueFeedService;
  private final AiGatewayService aiGatewayService;
  private final IssueCountryPerspectiveCacheRepository issueCountryPerspectiveCacheRepository;

  public IssueGroundedQaService(
    CountryIssueFeedService countryIssueFeedService,
    AiGatewayService aiGatewayService,
    IssueCountryPerspectiveCacheRepository issueCountryPerspectiveCacheRepository
  ) {
    this.countryIssueFeedService = countryIssueFeedService;
    this.aiGatewayService = aiGatewayService;
    this.issueCountryPerspectiveCacheRepository =
      issueCountryPerspectiveCacheRepository;
  }

  public ChatbotIssueQaResponse answerIssueQuestion(ChatbotIssueQaRequest request) {
    IssueMatchContext context = resolveIssueMatchContext(request);
    MatchedIssue matched = context.matched();
    List<ArticleSummaryResponse> sources = resolveSources(matched);
    TargetCountry targetCountry = isCountryPerspectiveQuestion(request.question())
      ? resolveTargetCountry(request)
      : null;

    if (targetCountry != null) {
      return buildCountryPerspectiveAnswer(context, request, matched, sources, targetCountry);
    }

    return new ChatbotIssueQaResponse(
      context.countryCode(),
      matched.issue().id(),
      matched.issue().title(),
      matched.subIssue() == null ? null : matched.subIssue().id(),
      matched.subIssue() == null ? null : matched.subIssue().title(),
      buildAnswer(context.countryCode(), request.question(), matched, sources),
      sources,
      List.of(),
      RESPONSE_SOURCE
    );
  }

  private ChatbotIssueQaResponse buildCountryPerspectiveAnswer(
    IssueMatchContext context,
    ChatbotIssueQaRequest request,
    MatchedIssue matched,
    List<ArticleSummaryResponse> sources,
    TargetCountry targetCountry
  ) {
    String issueId = matched.subIssue() == null
      ? matched.issue().id()
      : matched.subIssue().id();
    String issueTitle = matched.subIssue() == null
      ? matched.issue().title()
      : matched.subIssue().title();
    String issueSummary = matched.subIssue() == null
      ? matched.issue().summary()
      : matched.subIssue().summary();
    String issueBackground = matched.subIssue() == null
      ? matched.issue().background()
      : matched.subIssue().background();
    UUID cacheIssueId = parseUuidOrNull(issueId);

    if (cacheIssueId != null) {
      var cached = issueCountryPerspectiveCacheRepository.find(
        cacheIssueId,
        targetCountry.code()
      );
      if (
        cached.isPresent() && COUNTRY_PERSPECTIVE_SOURCE.equals(cached.get().source())
      ) {
        return buildCountryPerspectiveChatbotResponse(
          context,
          matched,
          cached.get().answerText(),
          cached.get().answerSections(),
          cached.get().sources(),
          cached.get().source()
        );
      }
    }

    AiIssueCountryPerspectiveResponse response = aiGatewayService.answerIssueCountryPerspective(
      new AiIssueCountryPerspectiveRequest(
        context.countryCode(),
        issueId,
        issueTitle,
        issueSummary,
        issueBackground,
        new AiIssueCountryPerspectiveRequest.Country(
          targetCountry.code(),
          targetCountry.name()
        ),
        request.question(),
        sources
          .stream()
          .limit(5)
          .map(source ->
            new AiIssueCountryPerspectiveRequest.Source(
              source.title(),
              source.url(),
              source.sourceName(),
              source.publishedAt()
            )
          )
          .toList()
      ),
      null,
      null,
      null
    );

    if (cacheIssueId != null && isCacheableCountryPerspectiveResponse(response)) {
      issueCountryPerspectiveCacheRepository.upsert(
        cacheIssueId,
        targetCountry.code(),
        targetCountry.name(),
        response
      );
    }

    return buildCountryPerspectiveChatbotResponse(
      context,
      matched,
      response.answerText(),
      response.answerSections(),
      response.sources(),
      response.source()
    );
  }

  private ChatbotIssueQaResponse buildCountryPerspectiveChatbotResponse(
    IssueMatchContext context,
    MatchedIssue matched,
    String answer,
    List<AiIssueCountryPerspectiveResponse.AnswerSection> responseSections,
    List<AiIssueCountryPerspectiveResponse.Source> responseSources,
    String source
  ) {
    return new ChatbotIssueQaResponse(
      context.countryCode(),
      matched.issue().id(),
      matched.issue().title(),
      matched.subIssue() == null ? null : matched.subIssue().id(),
      matched.subIssue() == null ? null : matched.subIssue().title(),
      answer,
      mapPerspectiveAnswerSections(responseSections),
      mapPerspectiveSources(responseSources),
      List.of(),
      source
    );
  }

  public ChatbotIssueRelatedVideosResponse findIssueRelatedVideos(
    ChatbotIssueQaRequest request
  ) {
    IssueMatchContext context = resolveIssueMatchContext(request);
    MatchedIssue matched = context.matched();
    List<ArticleSummaryResponse> sources = resolveSources(matched);
    List<ChatbotRelatedVideoResponse> relatedVideos = resolveRelatedVideos(
      context.countryCode(),
      request,
      matched,
      sources
    );

    return new ChatbotIssueRelatedVideosResponse(
      context.countryCode(),
      matched.issue().id(),
      matched.issue().title(),
      matched.subIssue() == null ? null : matched.subIssue().id(),
      matched.subIssue() == null ? null : matched.subIssue().title(),
      relatedVideos,
      RESPONSE_SOURCE
    );
  }

  private IssueMatchContext resolveIssueMatchContext(ChatbotIssueQaRequest request) {
    if (request.countryCode() == null) {
      throw new BusinessException(IssueFeedErrorCode.COUNTRY_NOT_FOUND);
    }

    CountryIssueFeedResponse feed = countryIssueFeedService.getCountryIssueFeed(
      request.countryCode(),
      request.pipelineRunId(),
      request.asOf()
    );
    MatchedIssue matched = resolveMatchedIssue(feed.issues(), request);

    return new IssueMatchContext(feed.countryCode(), matched);
  }

  private List<ChatbotRelatedVideoResponse> resolveRelatedVideos(
    String countryCode,
    ChatbotIssueQaRequest request,
    MatchedIssue matched,
    List<ArticleSummaryResponse> sources
  ) {
    String issueId = matched.subIssue() == null
      ? matched.issue().id()
      : matched.subIssue().id();
    String issueTitle = matched.subIssue() == null
      ? matched.issue().title()
      : matched.subIssue().title();
    String issueSummary = matched.subIssue() == null
      ? matched.issue().summary()
      : matched.subIssue().summary();
    String issueBackground = matched.subIssue() == null
      ? matched.issue().background()
      : matched.subIssue().background();

    AiIssueRelatedVideosResponse response = aiGatewayService.findIssueRelatedVideos(
      new AiIssueRelatedVideosRequest(
        countryCode,
        issueId,
        issueTitle,
        issueSummary,
        issueBackground,
        request.question(),
        sources
          .stream()
          .limit(5)
          .map(source ->
            new AiIssueRelatedVideosRequest.Source(
              source.title(),
              source.url(),
              source.sourceName(),
              source.publishedAt()
            )
          )
          .toList()
      ),
      null,
      null,
      null
    );

    return response
      .videos()
      .stream()
      .map(this::toChatbotRelatedVideo)
      .toList();
  }

  private ChatbotRelatedVideoResponse toChatbotRelatedVideo(
    AiIssueRelatedVideosResponse.Video video
  ) {
    return new ChatbotRelatedVideoResponse(
      video.videoId(),
      video.title(),
      video.channelTitle(),
      video.description(),
      video.publishedAt(),
      video.thumbnailUrl(),
      video.url(),
      video.embedUrl(),
      video.relevanceScore(),
      video.reason()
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
    String evidence = joinAvailableText("", summary, background);
    if (!evidence.isBlank()) {
      return "\"%s\"에 대한 현재 요약과 배경이 앞으로의 판단이나 후속 흐름을 이해하는 기준점이 되기 때문입니다.".formatted(
          subjectTitle
        );
    }

    return "\"%s\" 이슈의 구체적인 전개와 영향을 이어서 확인할 필요가 있기 때문입니다.".formatted(
        subjectTitle
      );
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

  private TargetCountry resolveTargetCountry(ChatbotIssueQaRequest request) {
    String code = normalizeCountryCode(request.targetCountryCode());
    String name = request.targetCountryName();
    TargetCountry fromCatalog = resolveTargetCountryFromPerspectiveCatalog(
      code,
      name
    );
    if (fromCatalog != null) {
      return fromCatalog;
    }

    if (code != null && TARGET_COUNTRIES.containsKey(code)) {
      TargetCountry configured = TARGET_COUNTRIES.get(code);
      return new TargetCountry(configured.code(), configured.name());
    }

    if (code != null && name != null) {
      return new TargetCountry(code, name);
    }

    if (name != null) {
      TargetCountry fromName = resolveTargetCountryFromText(name);
      if (fromName != null) {
        return fromName;
      }
    }

    return resolveTargetCountryFromText(request.question());
  }

  private TargetCountry resolveTargetCountryFromPerspectiveCatalog(
    String code,
    String name
  ) {
    List<CountryPerspectiveSearchCountryResponse> countries =
      safePerspectiveSearchCountries();
    if (countries.isEmpty()) {
      return null;
    }

    TargetCountry byName = findPerspectiveCatalogCountryByName(countries, name);
    if (byName != null) {
      return byName;
    }

    if (code == null) {
      return null;
    }

    return countries
      .stream()
      .filter(country ->
        code.equalsIgnoreCase(country.countryCode()) ||
        code.equalsIgnoreCase(country.iso2())
      )
      .findFirst()
      .map(country ->
        new TargetCountry(
          country.countryCode(),
          defaultText(name, country.name())
        )
      )
      .orElse(null);
  }

  private TargetCountry findPerspectiveCatalogCountryByName(
    List<CountryPerspectiveSearchCountryResponse> countries,
    String name
  ) {
    String normalizedName = normalizeForCountryCatalog(name);
    if (normalizedName.isBlank()) {
      return null;
    }

    return countries
      .stream()
      .filter(country ->
        normalizedName.equals(normalizeForCountryCatalog(country.name())) ||
        normalizedName.equals(normalizeForCountryCatalog(country.nameEn())) ||
        normalizedName.equals(normalizeForCountryCatalog(country.countryCode())) ||
        normalizedName.equals(normalizeForCountryCatalog(country.iso2()))
      )
      .findFirst()
      .map(country -> new TargetCountry(country.countryCode(), country.name()))
      .orElse(null);
  }

  private List<CountryPerspectiveSearchCountryResponse> safePerspectiveSearchCountries() {
    List<CountryPerspectiveSearchCountryResponse> countries =
      countryIssueFeedService.getPerspectiveSearchCountries();
    return countries == null ? List.of() : countries;
  }

  private String normalizeForCountryCatalog(String value) {
    if (value == null) {
      return "";
    }

    return value.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
  }

  private TargetCountry resolveTargetCountryFromText(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }

    String compact = value.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
    for (Map.Entry<String, String> entry : TARGET_COUNTRY_ALIASES.entrySet()) {
      if (compact.contains(entry.getKey().toLowerCase(Locale.ROOT))) {
        return TARGET_COUNTRIES.get(entry.getValue());
      }
    }

    for (Map.Entry<String, TargetCountry> entry : TARGET_COUNTRIES.entrySet()) {
      if (compact.contains(entry.getKey().toLowerCase(Locale.ROOT))) {
        return entry.getValue();
      }
    }

    return null;
  }

  private String normalizeCountryCode(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    return value.trim().toUpperCase(Locale.ROOT);
  }

  private boolean isCountryPerspectiveQuestion(String question) {
    String normalizedQuestion = normalizeForMatch(question);
    return (
      normalizedQuestion.contains("반응") ||
      normalizedQuestion.contains("관점") ||
      normalizedQuestion.contains("시각") ||
      normalizedQuestion.contains("입장") ||
      normalizedQuestion.contains("대응") ||
      normalizedQuestion.contains("어떻게 보") ||
      normalizedQuestion.contains("어떻게 생각") ||
      normalizedQuestion.contains("에서는")
    );
  }

  private List<ArticleSummaryResponse> mapPerspectiveSources(
    List<AiIssueCountryPerspectiveResponse.Source> sources
  ) {
    if (sources == null) {
      return List.of();
    }

    return sources
      .stream()
      .limit(5)
      .map(source ->
        new ArticleSummaryResponse(
          source.url(),
          displaySourceTitle(source),
          source.url(),
          source.sourceName(),
          parseOffsetDateTime(source.publishedAt())
        )
      )
      .toList();
  }

  private String displaySourceTitle(AiIssueCountryPerspectiveResponse.Source source) {
    if (source.translatedTitle() != null && !source.translatedTitle().isBlank()) {
      return source.translatedTitle().trim();
    }
    return source.title();
  }

  private List<ChatbotIssueQaResponse.AnswerSection> mapPerspectiveAnswerSections(
    List<AiIssueCountryPerspectiveResponse.AnswerSection> sections
  ) {
    if (sections == null) {
      return List.of();
    }

    return sections
      .stream()
      .filter(section -> section.content() != null && !section.content().isBlank())
      .map(section ->
        new ChatbotIssueQaResponse.AnswerSection(
          section.kind(),
          section.label(),
          section.content()
        )
      )
      .toList();
  }

  private OffsetDateTime parseOffsetDateTime(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }

    try {
      return OffsetDateTime.parse(value);
    } catch (RuntimeException ignored) {
      return null;
    }
  }

  private UUID parseUuidOrNull(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }

    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ignored) {
      return null;
    }
  }

  private boolean isCacheableCountryPerspectiveResponse(
    AiIssueCountryPerspectiveResponse response
  ) {
    return (
      response != null &&
      response.answerText() != null &&
      !response.answerText().isBlank() &&
      response.sources() != null &&
      !response.sources().isEmpty()
    );
  }

  private record MatchedIssue(
    IssueFeedItemResponse issue,
    SubIssueFeedItemResponse subIssue,
    int score
  ) {}

  private record IssueMatchContext(String countryCode, MatchedIssue matched) {}

  private record TargetCountry(String code, String name) {}
}
