package zigubon.backend.domain.issue.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.CompanyKeywordsPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.CompanyProfilePayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.GenerationPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.IssuePayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.PersonaPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.SelectedOptionPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.UserProfilePayload;
import zigubon.backend.domain.ai.dto.response.AiPersonalizedIssueSummaryResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.JobCategoriesResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.UserProfileResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.IssueSummaryContextRow;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;
import zigubon.backend.domain.persona.service.PersonaService;
import zigubon.backend.global.exception.BusinessException;

@Slf4j
@Service
public class PersonalizedIssueSummaryService {

  private static final String PROMPT_VERSION = "personalized-impact-v2";
  private static final int MAX_GENERATED_CONTENT_CHARS = 320;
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
    Map.entry("CAREGIVING_HOMEMAKER", "전업/돌봄"),
    Map.entry("RETIRED", "은퇴"),
    Map.entry("OTHER", "기타")
  );

  private static final String PERSON = "PERSON";
  private static final String COMPANY = "COMPANY";
  private static final Pattern TOKEN_SPLIT_PATTERN = Pattern.compile(
    "[^0-9A-Za-z가-힣]+"
  );
  private static final Set<String> LOW_SIGNAL_COMPANY_TERMS = Set.of(
    "회사",
    "기업",
    "사업",
    "시장",
    "고객",
    "일반",
    "소비자",
    "투자자",
    "주주",
    "서비스",
    "신규",
    "확대",
    "변화",
    "경쟁",
    "리스크",
    "기회",
    "글로벌",
    "진출",
    "파트너십",
    "산업",
    "기술",
    "운영"
  );

  private final PersonaService personaService;
  private final PersonalizedIssueSummaryRepository repository;
  private final AiGatewayService aiGatewayService;

  public PersonalizedIssueSummaryService(
    PersonaService personaService,
    PersonalizedIssueSummaryRepository repository,
    AiGatewayService aiGatewayService
  ) {
    this.personaService = personaService;
    this.repository = repository;
    this.aiGatewayService = aiGatewayService;
  }

  @Transactional
  public PersonalizedIssueSummaryResponse getOrCreatePersonalizedSummary(
    UUID issueId,
    UUID userId,
    String requestId,
    String traceId
  ) {
    return getOrCreatePersonalizedSummary(
      issueId,
      userId,
      null,
      requestId,
      traceId
    );
  }

  @Transactional
  public PersonalizedIssueSummaryResponse getOrCreatePersonalizedSummary(
    UUID issueId,
    UUID userId,
    String personaId,
    String requestId,
    String traceId
  ) {
    UUID resolvedPersonaId = personaService.resolvePersonaId(userId, personaId);
    PersonaResponse persona = personaService.getPersona(userId, resolvedPersonaId);
    String personaSnapshotHash = personaService.buildPersonaSnapshotHash(
      userId,
      resolvedPersonaId
    );

    return repository
      .findPersonaContent(
        resolvedPersonaId,
        issueId,
        personaSnapshotHash,
        PROMPT_VERSION
      )
      .map(content ->
        new PersonalizedIssueSummaryResponse(
          issueId.toString(),
          content,
          PROMPT_VERSION,
          true
        )
      )
      .orElseGet(() ->
        createAndCachePersonalizedSummary(
          issueId,
          userId,
          persona,
          personaSnapshotHash,
          requestId,
          traceId
        )
      );
  }

  private PersonalizedIssueSummaryResponse createAndCachePersonalizedSummary(
    UUID issueId,
    UUID userId,
    PersonaResponse persona,
    String personaSnapshotHash,
    String requestId,
    String traceId
  ) {
    IssueSummaryContextRow issue = repository
      .findIssueSummaryContext(issueId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found.")
      );

    GeneratedPersonalizedContent generatedContent = generatePersonalizedContent(
      issue,
      persona,
      requestId,
      traceId,
      userId.toString()
    );
    if (generatedContent.cacheable()) {
      repository.upsertPersonaContent(
        UUID.fromString(persona.id()),
        issueId,
        personaSnapshotHash,
        generatedContent.content(),
        PROMPT_VERSION,
        generatedContent.model()
      );
    } else {
      log.info(
        "[personalized-summary] fallback_response_not_cached issueId={} personaId={} promptVersion={}",
        issueId,
        persona.id(),
        PROMPT_VERSION
      );
    }

    return new PersonalizedIssueSummaryResponse(
      issueId.toString(),
      generatedContent.content(),
      PROMPT_VERSION,
      false
    );
  }

  private GeneratedPersonalizedContent generatePersonalizedContent(
    IssueSummaryContextRow issue,
    PersonaResponse persona,
    String requestId,
    String traceId,
    String userId
  ) {
    try {
      AiPersonalizedIssueSummaryResponse response = aiGatewayService.generatePersonalizedIssueSummary(
        buildAiRequest(issue, persona),
        requestId,
        traceId,
        userId
      );

      log.info(
        "[personalized-summary] ai_generation_done issueId={} source={} model={} warnings={}",
        issue.issueId(),
        value(response.source()).isBlank() ? "-" : response.source(),
        value(response.model()).isBlank() ? "-" : response.model(),
        response.warnings() == null ? "-" : String.join(",", response.warnings())
      );
      return new GeneratedPersonalizedContent(
        response.content().trim(),
        true,
        value(response.model()).isBlank() ? null : response.model()
      );
    } catch (BusinessException exception) {
      log.warn(
        "[personalized-summary] ai_generation_failed_fallback issueId={} errorCode={} message={}",
        issue.issueId(),
        exception.getErrorCode().getCode(),
        exception.getMessage()
      );
      return new GeneratedPersonalizedContent(
        buildPersonalizedContent(issue, persona),
        false,
        null
      );
    }
  }

  private AiPersonalizedIssueSummaryRequest buildAiRequest(
    IssueSummaryContextRow issue,
    PersonaResponse persona
  ) {
    UserProfilePayload personProfile = PERSON.equals(persona.perspectiveType())
      ? buildUserProfilePayload(persona)
      : null;
    CompanyProfilePayload companyProfile = COMPANY.equals(persona.perspectiveType())
      ? new CompanyProfilePayload(
        persona.companyProfile() == null
          ? null
          : persona.companyProfile().companyContext(),
        buildCompanyKeywordsPayload(persona)
      )
      : null;

    return new AiPersonalizedIssueSummaryRequest(
      new IssuePayload(
        issue.issueId().toString(),
        value(issue.issueType()).isBlank() ? "ROOT" : issue.issueType(),
        issue.title(),
        value(issue.summary()),
        value(issue.background())
      ),
      personProfile,
      new PersonaPayload(
        persona.id(),
        persona.name(),
        persona.perspectiveType(),
        persona.explanationLevel(),
        personProfile,
        companyProfile
      ),
      new GenerationPayload(
        "ko",
        PROMPT_VERSION,
        MAX_GENERATED_CONTENT_CHARS
      )
    );
  }

  private UserProfilePayload buildUserProfilePayload(PersonaResponse persona) {
    return new UserProfilePayload(
      new SelectedOptionPayload(
        persona.personProfile() == null
          ? null
          : persona.personProfile().careerStatus(),
        labelCareerStatus(
          persona.personProfile() == null
            ? null
            : persona.personProfile().careerStatus()
        )
      ),
      persona.explanationLevel(),
      toAiPersonaOptions(persona.jobCategories().roles()),
      toAiPersonaOptions(persona.jobCategories().industries()),
      toAiPersonaOptions(persona.interestTopics()),
      toAiPersonaOptions(persona.assetTopics())
    );
  }

  private CompanyKeywordsPayload buildCompanyKeywordsPayload(
    PersonaResponse persona
  ) {
    if (persona.companyProfile() == null || persona.companyProfile().keywords() == null) {
      return CompanyKeywordsPayload.empty();
    }
    PersonaResponse.CompanyKeywordsResponse keywords = persona.companyProfile()
      .keywords();
    return new CompanyKeywordsPayload(
      toAiPersonaOptions(keywords.industries()),
      toAiPersonaOptions(keywords.businessModels()),
      toAiPersonaOptions(keywords.customers()),
      toAiPersonaOptions(keywords.sensitiveIssues()),
      toAiPersonaOptions(keywords.risks()),
      toAiPersonaOptions(keywords.opportunities())
    );
  }

  private String buildPersonalizedContent(
    IssueSummaryContextRow issue,
    PersonaResponse persona
  ) {
    if (COMPANY.equals(persona.perspectiveType())) {
      return buildCompanyPersonalizedContent(issue, persona);
    }
    OnboardingResponse onboarding = toOnboardingResponse(persona);
    String profile = buildProfilePhrase(onboarding);
    String background = value(issue.background());

    if ("EASY".equals(onboarding.userProfile().explanationLevel())) {
      return limitContent("사용자 영향: " +
      profile +
      "라면 이 이슈를 생활이나 진로 선택과 연결해 가볍게 살펴볼 만합니다. " +
      easyActionPhrase(onboarding));
    }

    return limitContent("사용자 영향: " +
    profile +
    "라면 이 이슈를 관심 분야와 나의 역할에 어떤 신호가 되는지 점검하는 관점으로 보면 좋습니다. " +
    generalActionPhrase(onboarding, background));
  }

  private String buildCompanyPersonalizedContent(
    IssueSummaryContextRow issue,
    PersonaResponse persona
  ) {
    String name = value(persona.name()).isBlank() ? "회사 관점" : persona.name();
    String context = persona.companyProfile() == null
      ? ""
      : value(persona.companyProfile().companyContext());
    String keywordPhrase = buildCompanyKeywordPhrase(persona);
    String title = value(issue.title());

    if (!isIssueRelevantToCompany(issue, persona)) {
      return buildWeakCompanyRelevanceContent(name);
    }

    String base = "회사 영향: " +
      name +
      "에서는 " +
      (title.isBlank() ? "이 이슈" : title) +
      "를 비용, 규제, 고객 수요, 공급망 변화와 연결해 점검하는 것이 좋습니다. ";
    if (!keywordPhrase.isBlank()) {
      return limitContent(base + keywordPhrase + " 관점에서 실제 사업 영향으로 이어지는지 확인해 보세요.");
    }
    if (!context.isBlank()) {
      return limitContent(base +
      "회사 설명에 포함된 민감 산업과 리스크 키워드가 실제 사업 영향으로 이어지는지 확인해 보세요.");
    }
    return limitContent(base + "관련 부서가 확인해야 할 리스크와 기회 신호를 함께 정리해 보세요.");
  }

  private String buildWeakCompanyRelevanceContent(String name) {
    return limitContent(
      "회사 영향: " +
      name +
      " 프로필과 이 이슈를 직접 연결할 만한 근거가 부족합니다. " +
      "후속 보도에서 회사명, 산업, 고객, 공급망, 규제 키워드가 함께 등장하는지 확인해 보세요."
    );
  }

  private boolean isIssueRelevantToCompany(
    IssueSummaryContextRow issue,
    PersonaResponse persona
  ) {
    String issueText = normalizeForMatching(
      String.join(
        " ",
        value(issue.title()),
        value(issue.summary()),
        value(issue.background())
      )
    );
    if (issueText.isBlank()) {
      return false;
    }

    String personaName = normalizeForMatching(value(persona.name()));
    if (!personaName.isBlank() && issueText.contains(personaName)) {
      return true;
    }

    List<String> terms = buildCompanyRelevanceTerms(persona);
    int matchedTermCount = 0;
    for (String term : terms) {
      if (!issueText.contains(term)) {
        continue;
      }
      if (isStrongCompanyRelevanceTerm(term)) {
        return true;
      }
      matchedTermCount++;
      if (matchedTermCount >= 2) {
        return true;
      }
    }

    return false;
  }

  private List<String> buildCompanyRelevanceTerms(PersonaResponse persona) {
    Set<String> terms = new LinkedHashSet<>();
    if (persona.companyProfile() != null) {
      addRelevanceTerms(terms, persona.companyProfile().companyContext());
      PersonaResponse.CompanyKeywordsResponse keywords = persona.companyProfile()
        .keywords();
      if (keywords != null) {
        addOptionRelevanceTerms(terms, keywords.industries());
        addOptionRelevanceTerms(terms, keywords.businessModels());
        addOptionRelevanceTerms(terms, keywords.customers());
        addOptionRelevanceTerms(terms, keywords.sensitiveIssues());
        addOptionRelevanceTerms(terms, keywords.risks());
        addOptionRelevanceTerms(terms, keywords.opportunities());
      }
    }
    return new ArrayList<>(terms);
  }

  private void addOptionRelevanceTerms(
    Set<String> terms,
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null) {
      return;
    }
    options.forEach(option -> addRelevanceTerms(terms, option.label()));
  }

  private void addRelevanceTerms(Set<String> terms, String value) {
    String normalized = normalizeWhitespace(value(value)).toLowerCase();
    if (normalized.isBlank()) {
      return;
    }
    for (String token : TOKEN_SPLIT_PATTERN.split(normalized)) {
      if (isUsableCompanyRelevanceTerm(token)) {
        terms.add(token);
      }
    }
  }

  private boolean isUsableCompanyRelevanceTerm(String term) {
    if (term == null || term.isBlank()) {
      return false;
    }
    if (LOW_SIGNAL_COMPANY_TERMS.contains(term)) {
      return false;
    }
    return term.length() >= 2;
  }

  private boolean isStrongCompanyRelevanceTerm(String term) {
    if (term == null) {
      return false;
    }
    boolean hasKorean = term.chars().anyMatch(this::isKoreanCodePoint);
    return hasKorean ? term.length() >= 3 : term.length() >= 4;
  }

  private boolean isKoreanCodePoint(int codePoint) {
    return codePoint >= '가' && codePoint <= '힣';
  }

  private String buildCompanyKeywordPhrase(PersonaResponse persona) {
    if (persona.companyProfile() == null || persona.companyProfile().keywords() == null) {
      return "";
    }
    PersonaResponse.CompanyKeywordsResponse keywords = persona.companyProfile()
      .keywords();
    List<String> parts = List.of(
      labelPart("산업", keywords.industries()),
      labelPart("고객군", keywords.customers()),
      labelPart("리스크", keywords.risks()),
      labelPart("기회", keywords.opportunities())
    )
      .stream()
      .filter(part -> !part.isBlank())
      .toList();
    return String.join(", ", parts);
  }

  private String labelPart(
    String label,
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    String values = labelsPersonaOptions(options);
    return values.isBlank() ? "" : label + " " + values;
  }

  private String easyActionPhrase(OnboardingResponse onboarding) {
    if (!isEmpty(onboarding.interestTopics())) {
      return "선택한 관심사와 이어지는 생활, 학습, 진로 변화가 있는지 가볍게 확인해 보세요.";
    }
    return "내 학습이나 진로 선택과 연결되는 키워드가 있는지 먼저 확인해 보세요.";
  }

  private String generalActionPhrase(
    OnboardingResponse onboarding,
    String background
  ) {
    if (!isEmpty(onboarding.jobCategories().roles())) {
      return "관련 직무 공고, 요구 역량, 기술 키워드가 함께 늘어나는지 확인하면 커리어 판단에 도움이 됩니다.";
    }
    if (!isEmpty(onboarding.assetTopics())) {
      return "투자나 자산 관점에서는 단기 가격 반응보다 정책 변화, 수요 변화, 리스크 요인이 이어지는지를 같이 확인하는 것이 좋습니다.";
    }
    if (!background.isBlank()) {
      return "배경 흐름 중 내 관심 분야와 이어지는 키워드가 반복되는지 보면 지속적으로 볼 주제인지 판단하기 쉽습니다.";
    }
    return "관심 분야와 직접 연결되는 키워드가 있는지 먼저 확인하고, 후속 이슈에서 영향 범위가 넓어지는지 살펴보는 것이 좋습니다.";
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
      builder.append(", 가까운 분야: ").append(roles);
    }
    if (!industries.isBlank()) {
      builder.append(", 세부 산업 관심: ").append(industries);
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

  private String labelsPersonaOptions(
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return "";
    }

    return String.join(
      ", ",
      options
        .stream()
        .sorted(Comparator.comparing(option -> value(option.label())))
        .map(PersonaResponse.SelectedOptionResponse::label)
        .map(this::value)
        .filter(label -> !label.isBlank())
        .distinct()
        .limit(4)
        .toList()
    );
  }

  private List<SelectedOptionPayload> toAiOptions(
    List<SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return List.of();
    }

    return options
      .stream()
      .map(option ->
        new SelectedOptionPayload(
          value(option.code()),
          value(option.label())
        )
      )
      .filter(option ->
        option.code() != null ||
        option.label() != null
      )
      .toList();
  }

  private List<SelectedOptionPayload> toAiPersonaOptions(
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return List.of();
    }

    return options
      .stream()
      .map(option ->
        new SelectedOptionPayload(
          value(option.code()),
          value(option.label())
        )
      )
      .filter(option ->
        option.code() != null ||
        option.label() != null
      )
      .toList();
  }

  private OnboardingResponse toOnboardingResponse(PersonaResponse persona) {
    return new OnboardingResponse(
      new UserProfileResponse(
        persona.personProfile() == null
          ? null
          : persona.personProfile().careerStatus(),
        persona.explanationLevel()
      ),
      new JobCategoriesResponse(
        toOnboardingOptions(persona.jobCategories().roles()),
        toOnboardingOptions(persona.jobCategories().industries())
      ),
      toOnboardingOptions(persona.interestTopics()),
      toOnboardingOptions(persona.assetTopics())
    );
  }

  private List<SelectedOptionResponse> toOnboardingOptions(
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return List.of();
    }
    return options
      .stream()
      .map(option -> new SelectedOptionResponse(option.code(), option.label()))
      .toList();
  }

  private boolean isEmpty(List<SelectedOptionResponse> options) {
    return options == null || options.isEmpty();
  }

  private String limitContent(String value) {
    String normalized = normalizeWhitespace(value);
    if (normalized.length() <= MAX_GENERATED_CONTENT_CHARS) {
      return normalized;
    }
    return trimTrailingSummarySeparators(
      normalized.substring(0, MAX_GENERATED_CONTENT_CHARS)
    ) +
    "...";
  }

  private String trimTrailingSummarySeparators(String value) {
    int endExclusive = value.length();
    while (
      endExclusive > 0 &&
      isSummarySeparator(value.charAt(endExclusive - 1))
    ) {
      endExclusive--;
    }
    return value.substring(0, endExclusive);
  }

  private boolean isSummarySeparator(char value) {
    return value == ' ' ||
      value == ',' ||
      value == '.' ||
      value == ';' ||
      value == ':';
  }

  private String normalizeWhitespace(String value) {
    String trimmed = value.trim();
    StringBuilder builder = new StringBuilder(trimmed.length());
    boolean previousWasWhitespace = false;

    for (int index = 0; index < trimmed.length(); index++) {
      char current = trimmed.charAt(index);
      if (Character.isWhitespace(current)) {
        if (!previousWasWhitespace) {
          builder.append(' ');
          previousWasWhitespace = true;
        }
        continue;
      }

      builder.append(current);
      previousWasWhitespace = false;
    }

    return builder.toString();
  }

  private String normalizeForMatching(String value) {
    return normalizeWhitespace(value(value))
      .toLowerCase()
      .replace(" ", "");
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

  private record GeneratedPersonalizedContent(
    String content,
    boolean cacheable,
    String model
  ) {}
}
