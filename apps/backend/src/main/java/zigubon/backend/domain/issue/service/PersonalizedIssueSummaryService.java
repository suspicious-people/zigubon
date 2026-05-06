package zigubon.backend.domain.issue.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;
import zigubon.backend.domain.auth.service.OnboardingService;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.IssueSummaryContextRow;

@Service
public class PersonalizedIssueSummaryService {

  private static final String PROMPT_VERSION = "personalized-impact-v1";
  private static final Map<String, String> CAREER_STATUS_LABELS = Map.ofEntries(
    Map.entry("STUDENT", "학생"),
    Map.entry("JOB_SEEKER", "취업준비생"),
    Map.entry("EMPLOYED", "직장인"),
    Map.entry("FREELANCER", "프리랜서"),
    Map.entry("SELF_EMPLOYED", "자영업자"),
    Map.entry("STARTUP_PREPARING", "창업 준비 중"),
    Map.entry("STARTUP_EMPLOYEE", "스타트업 종사자"),
    Map.entry("UNEMPLOYED", "무직"),
    Map.entry("ON_LEAVE", "휴직 중"),
    Map.entry("CAREER_TRANSITION", "이직/커리어 전환 준비 중"),
    Map.entry("OTHER", "기타")
  );

  private final OnboardingService onboardingService;
  private final PersonalizedIssueSummaryRepository repository;

  public PersonalizedIssueSummaryService(
    OnboardingService onboardingService,
    PersonalizedIssueSummaryRepository repository
  ) {
    this.onboardingService = onboardingService;
    this.repository = repository;
  }

  @Transactional
  public PersonalizedIssueSummaryResponse getOrCreatePersonalizedSummary(
    UUID issueId,
    UUID userId
  ) {
    OnboardingResponse onboarding = onboardingService.getUserOnboarding(userId);
    String onboardingHash = calculateOnboardingHash(onboarding);

    return repository
      .findContent(issueId, onboardingHash, PROMPT_VERSION)
      .map(content ->
        new PersonalizedIssueSummaryResponse(
          issueId.toString(),
          content,
          PROMPT_VERSION,
          true
        )
      )
      .orElseGet(() ->
        createAndCachePersonalizedSummary(issueId, onboarding, onboardingHash)
      );
  }

  private PersonalizedIssueSummaryResponse createAndCachePersonalizedSummary(
    UUID issueId,
    OnboardingResponse onboarding,
    String onboardingHash
  ) {
    IssueSummaryContextRow issue = repository
      .findIssueSummaryContext(issueId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found.")
      );

    String content = buildPersonalizedContent(issue, onboarding);
    repository.upsertContent(issueId, onboardingHash, content, PROMPT_VERSION);

    return new PersonalizedIssueSummaryResponse(
      issueId.toString(),
      content,
      PROMPT_VERSION,
      false
    );
  }

  private String calculateOnboardingHash(OnboardingResponse onboarding) {
    return sha256Hex(buildCanonicalOnboarding(onboarding));
  }

  private String buildCanonicalOnboarding(OnboardingResponse onboarding) {
    return String.join(
      "\n",
      "career_status=" + value(onboarding.userProfile().careerStatus()),
      "explanation_level=" + value(onboarding.userProfile().explanationLevel()),
      "roles=" + canonicalCodes(onboarding.jobCategories().roles()),
      "industries=" + canonicalCodes(onboarding.jobCategories().industries()),
      "interest_topics=" + canonicalCodes(onboarding.interestTopics()),
      "asset_topics=" + canonicalCodes(onboarding.assetTopics())
    );
  }

  private String buildPersonalizedContent(
    IssueSummaryContextRow issue,
    OnboardingResponse onboarding
  ) {
    String profile = buildProfilePhrase(onboarding);
    String issueSummary = firstNonBlank(issue.summary(), issue.title());
    String background = value(issue.background());

    if ("EASY".equals(onboarding.userProfile().explanationLevel())) {
      return "사용자 영향: " +
      profile +
      "에게 이 이슈는 '" +
      issue.title() +
      "' 흐름을 쉽게 이해하고 생활이나 진로와 연결해 볼 만한 주제입니다. " +
      "핵심은 " +
      issueSummary +
      "라는 점이에요. " +
      easyActionPhrase(onboarding);
    }

    return "사용자 영향: " +
    profile +
    "에게 이 이슈는 '" +
    issue.title() +
    "'의 변화가 관심 분야와 직무/산업 선택에 어떤 신호를 주는지 점검할 근거가 됩니다. " +
    "현재 요약 기준 핵심 흐름은 " +
    issueSummary +
    ". " +
    generalActionPhrase(onboarding, background);
  }

  private String easyActionPhrase(OnboardingResponse onboarding) {
    if (!isEmpty(onboarding.interestTopics())) {
      return "선택한 관심사와 연결해서 '내 주변이나 앞으로의 선택에 어떤 변화가 생길까'를 중심으로 살펴보세요.";
    }
    return "어려운 용어보다 '무슨 일이 생겼고, 왜 사람들이 중요하게 보는지'를 먼저 확인해 보세요.";
  }

  private String generalActionPhrase(
    OnboardingResponse onboarding,
    String background
  ) {
    if (!isEmpty(onboarding.jobCategories().roles())) {
      return "면접, 업무 리서치, 커리어 준비에 활용한다면 관련 규제, 시장 반응, 기술 적용 가능성을 함께 정리해 두는 것이 좋습니다.";
    }
    if (!isEmpty(onboarding.assetTopics())) {
      return "투자나 자산 관점에서는 단기 가격 반응보다 정책 변화, 수요 변화, 리스크 요인이 이어지는지를 같이 확인하는 것이 좋습니다.";
    }
    if (!background.isBlank()) {
      return "배경 흐름까지 함께 보면 이 이슈가 단기 사건인지 구조적 변화인지 구분하는 데 도움이 됩니다.";
    }
    return "관심 분야와 직접 연결되는 키워드가 있는지 먼저 확인하고, 후속 기사에서 영향 범위가 넓어지는지 살펴보는 것이 좋습니다.";
  }

  private String buildProfilePhrase(OnboardingResponse onboarding) {
    String careerStatus = labelCareerStatus(
      onboarding.userProfile().careerStatus()
    );
    String roles = labels(onboarding.jobCategories().roles());
    String industries = labels(onboarding.jobCategories().industries());
    String interests = labels(onboarding.interestTopics());
    String assets = labels(onboarding.assetTopics());

    StringBuilder builder = new StringBuilder();
    builder.append(careerStatus).append(" 사용자");
    if (!roles.isBlank()) {
      builder.append(", 직무 관심: ").append(roles);
    }
    if (!industries.isBlank()) {
      builder.append(", 산업 관심: ").append(industries);
    }
    if (!interests.isBlank()) {
      builder.append(", 관심사: ").append(interests);
    }
    if (!assets.isBlank()) {
      builder.append(", 자산 관심: ").append(assets);
    }
    return builder.toString();
  }

  private String labelCareerStatus(String careerStatus) {
    String normalized = value(careerStatus);
    return CAREER_STATUS_LABELS.getOrDefault(normalized, normalized);
  }

  private String canonicalCodes(List<SelectedOptionResponse> options) {
    if (options == null || options.isEmpty()) {
      return "";
    }

    return options
      .stream()
      .map(SelectedOptionResponse::code)
      .map(this::value)
      .filter(code -> !code.isBlank())
      .sorted()
      .distinct()
      .toList()
      .toString();
  }

  private String labels(List<SelectedOptionResponse> options) {
    if (options == null || options.isEmpty()) {
      return "";
    }

    return String.join(
      ", ",
      options
        .stream()
        .sorted(Comparator.comparing(option -> value(option.label())))
        .map(SelectedOptionResponse::label)
        .map(this::value)
        .filter(label -> !label.isBlank())
        .distinct()
        .limit(4)
        .toList()
    );
  }

  private String firstNonBlank(String primary, String fallback) {
    String normalizedPrimary = value(primary);
    return normalizedPrimary.isBlank() ? value(fallback) : normalizedPrimary;
  }

  private boolean isEmpty(List<SelectedOptionResponse> options) {
    return options == null || options.isEmpty();
  }

  private String value(String value) {
    return value == null ? "" : value.trim();
  }

  private String sha256Hex(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
      StringBuilder builder = new StringBuilder(hash.length * 2);
      for (byte item : hash) {
        builder.append("%02x".formatted(item));
      }
      return builder.toString();
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is not available.", exception);
    }
  }
}
