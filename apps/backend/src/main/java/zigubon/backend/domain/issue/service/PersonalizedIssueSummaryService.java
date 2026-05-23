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
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.EvidenceArticlePayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.GenerationPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.IssuePayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.PersonaPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.SelectedOptionPayload;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest.UserProfilePayload;
import zigubon.backend.domain.ai.dto.request.AiTextEmbeddingBatchRequest;
import zigubon.backend.domain.ai.dto.request.AiTextEmbeddingRequest;
import zigubon.backend.domain.ai.dto.response.AiPersonalizedIssueSummaryResponse;
import zigubon.backend.domain.ai.dto.response.AiTextEmbeddingBatchResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.JobCategoriesResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.UserProfileResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.CachedPersonaContentRow;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.EmbeddedHighlightCandidateRow;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.HighlightCandidateScoreRow;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.IssueSummaryContextRow;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.PersonalizedEvidenceArticleRow;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;
import zigubon.backend.domain.persona.service.PersonaService;
import zigubon.backend.global.exception.BusinessException;

@Slf4j
@Service
public class PersonalizedIssueSummaryService {

  private static final String PROMPT_VERSION = "personalized-impact-rag-v1";
  private static final int MAX_GENERATED_CONTENT_CHARS = 320;
  private static final int MAX_EVIDENCE_ARTICLE_COUNT = 5;
  private static final int MAX_EVIDENCE_ARTICLE_CONTENT_CHARS = 900;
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
  private static final Pattern HIGHLIGHT_PHRASE_SPLIT_PATTERN = Pattern.compile(
    "[\\n\\r.!?。！？,;:]+"
  );
  private static final Pattern HIGHLIGHT_TOKEN_SPLIT_PATTERN = Pattern.compile(
    "[^0-9A-Za-z가-힣/+.-]+"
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
  private static final int MAX_HIGHLIGHT_KEYWORD_COUNT = 7;
  private static final int MAX_HIGHLIGHT_CANDIDATE_COUNT = 32;
  private static final int MAX_HIGHLIGHT_KEYWORD_CHARS = 36;
  private static final String HIGHLIGHT_EMBEDDING_VERSION =
    "personalized-summary-highlight-v1";
  private static final Set<String> LOW_SIGNAL_HIGHLIGHT_TERMS = Set.of(
    "회사",
    "기업",
    "사업",
    "시장",
    "고객",
    "산업",
    "비용",
    "규제",
    "수요",
    "공급망",
    "변화",
    "리스크",
    "기회",
    "이슈",
    "영향",
    "관점",
    "검토",
    "확인",
    "점검",
    "운영",
    "플랫폼",
    "서비스",
    "관련",
    "강화",
    "확대",
    "가능성",
    "징후",
    "비중",
    "우선",
    "보이면",
    "보세요",
    "두는",
    "두고",
    "염두",
    "미칠"
  );
  private static final Set<String> HIGHLIGHT_PHRASE_STOP_TERMS = Set.of(
    "은",
    "는",
    "이",
    "가",
    "을",
    "를",
    "및",
    "또는",
    "그리고",
    "특히",
    "에서",
    "으로",
    "관련",
    "관점",
    "영향",
    "점검",
    "검토",
    "확인",
    "보세요",
    "보이면",
    "좋습니다",
    "합니다",
    "두는",
    "두고",
    "염두",
    "미칠",
    "가능성",
    "징후"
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
    IssueSummaryContextRow issue = repository
      .findIssueSummaryContext(issueId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found.")
      );
    List<PersonalizedEvidenceArticleRow> evidenceArticles =
      findPersonaMatchedEvidenceArticles(
        issue.issueId(),
        userId,
        resolvedPersonaId,
        requestId,
        traceId
      );
    String personalizedSummarySnapshotHash = buildPersonalizedSummarySnapshotHash(
      personaSnapshotHash,
      evidenceArticles
    );

    return repository
      .findPersonaContent(
        resolvedPersonaId,
        issueId,
        personalizedSummarySnapshotHash,
        PROMPT_VERSION
      )
      .map(cached ->
        buildCachedPersonalizedSummaryResponse(
          resolvedPersonaId,
          issue,
          persona,
          personalizedSummarySnapshotHash,
          cached,
          userId,
          requestId,
          traceId
        )
      )
      .orElseGet(() ->
        createAndCachePersonalizedSummary(
          issue,
          userId,
          persona,
          personalizedSummarySnapshotHash,
          evidenceArticles,
          requestId,
          traceId
        )
    );
  }

  private PersonalizedIssueSummaryResponse buildCachedPersonalizedSummaryResponse(
    UUID personaId,
    IssueSummaryContextRow issue,
    PersonaResponse persona,
    String personaSnapshotHash,
    CachedPersonaContentRow cached,
    UUID userId,
    String requestId,
    String traceId
  ) {
    List<String> highlightKeywords = cached.highlightKeywords();
    if (highlightKeywords == null || highlightKeywords.isEmpty()) {
      highlightKeywords = buildHighlightKeywords(
        cached.content(),
        issue,
        persona,
        userId,
        personaId,
        requestId,
        traceId
      );
      repository.updatePersonaHighlightKeywords(
        personaId,
        issue.issueId(),
        personaSnapshotHash,
        PROMPT_VERSION,
        highlightKeywords
      );
    }

    return new PersonalizedIssueSummaryResponse(
      issue.issueId().toString(),
      cached.content(),
      PROMPT_VERSION,
      true,
      highlightKeywords
    );
  }

  private PersonalizedIssueSummaryResponse createAndCachePersonalizedSummary(
    IssueSummaryContextRow issue,
    UUID userId,
    PersonaResponse persona,
    String personalizedSummarySnapshotHash,
    List<PersonalizedEvidenceArticleRow> evidenceArticles,
    String requestId,
    String traceId
  ) {
    GeneratedPersonalizedContent generatedContent = generatePersonalizedContent(
      issue,
      persona,
      evidenceArticles,
      requestId,
      traceId,
      userId.toString()
    );
    UUID personaId = UUID.fromString(persona.id());
    List<String> highlightKeywords = buildHighlightKeywords(
      generatedContent.content(),
      issue,
      persona,
      userId,
      personaId,
      requestId,
      traceId
    );
    if (generatedContent.cacheable()) {
      repository.upsertPersonaContent(
        personaId,
        issue.issueId(),
        personalizedSummarySnapshotHash,
        generatedContent.content(),
        PROMPT_VERSION,
        generatedContent.model(),
        highlightKeywords
      );
    } else {
      log.info(
        "[personalized-summary] fallback_response_not_cached issueId={} personaId={} promptVersion={}",
        issue.issueId(),
        persona.id(),
        PROMPT_VERSION
      );
    }

    return new PersonalizedIssueSummaryResponse(
      issue.issueId().toString(),
      generatedContent.content(),
      PROMPT_VERSION,
      false,
      highlightKeywords
    );
  }

  private GeneratedPersonalizedContent generatePersonalizedContent(
    IssueSummaryContextRow issue,
    PersonaResponse persona,
    List<PersonalizedEvidenceArticleRow> evidenceArticles,
    String requestId,
    String traceId,
    String userId
  ) {
    try {
      AiPersonalizedIssueSummaryResponse response = aiGatewayService.generatePersonalizedIssueSummary(
        buildAiRequest(issue, persona, evidenceArticles),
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
    PersonaResponse persona,
    List<PersonalizedEvidenceArticleRow> evidenceArticles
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
      toEvidenceArticlePayloads(evidenceArticles),
      new GenerationPayload(
        "ko",
        PROMPT_VERSION,
        MAX_GENERATED_CONTENT_CHARS
      )
    );
  }

  private List<PersonalizedEvidenceArticleRow> findPersonaMatchedEvidenceArticles(
    UUID issueId,
    UUID userId,
    UUID personaId,
    String requestId,
    String traceId
  ) {
    try {
      if (!personaService.ensurePersonaEmbedding(userId, personaId)) {
        log.info(
          "[personalized-summary] evidence_articles_skipped issueId={} personaId={} reason=persona_embedding_unavailable",
          issueId,
          personaId
        );
        return List.of();
      }

      List<PersonalizedEvidenceArticleRow> articles =
        repository.findPersonaMatchedEvidenceArticles(
          issueId,
          personaId,
          MAX_EVIDENCE_ARTICLE_COUNT
        );
      log.info(
        "[personalized-summary] evidence_articles_ranked issueId={} personaId={} count={} requestId={} traceId={}",
        issueId,
        personaId,
        articles == null ? 0 : articles.size(),
        value(requestId).isBlank() ? "-" : requestId,
        value(traceId).isBlank() ? "-" : traceId
      );
      return articles == null ? List.of() : articles;
    } catch (RuntimeException exception) {
      log.warn(
        "[personalized-summary] evidence_article_rank_failed issueId={} personaId={} error={}",
        issueId,
        personaId,
        exception.getMessage()
      );
      return List.of();
    }
  }

  private List<EvidenceArticlePayload> toEvidenceArticlePayloads(
    List<PersonalizedEvidenceArticleRow> evidenceArticles
  ) {
    if (evidenceArticles == null || evidenceArticles.isEmpty()) {
      return List.of();
    }

    return evidenceArticles
      .stream()
      .map(article ->
        new EvidenceArticlePayload(
          article.id() == null ? null : article.id().toString(),
          article.title(),
          limitEvidenceArticleContent(article.content()),
          article.url(),
          article.sourceName(),
          article.publishedAt(),
          article.language(),
          article.category(),
          article.clusterScore(),
          article.personaSimilarity()
        )
      )
      .toList();
  }

  private String buildPersonalizedSummarySnapshotHash(
    String personaSnapshotHash,
    List<PersonalizedEvidenceArticleRow> evidenceArticles
  ) {
    String evidenceHash = evidenceArticles == null || evidenceArticles.isEmpty()
      ? "no-evidence"
      : evidenceArticles
        .stream()
        .map(article -> article.id() == null ? "" : article.id().toString())
        .filter(id -> !id.isBlank())
        .toList()
        .toString();
    return sha256Hex(value(personaSnapshotHash) + "\n" + evidenceHash);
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

  private List<String> buildHighlightKeywords(
    String content,
    IssueSummaryContextRow issue,
    PersonaResponse persona,
    UUID userId,
    UUID personaId,
    String requestId,
    String traceId
  ) {
    String normalizedContent = normalizeHighlightText(content).toLowerCase();
    if (normalizedContent.isBlank()) {
      return List.of();
    }

    List<String> candidates = buildHighlightCandidates(content, issue, persona);
    if (candidates.isEmpty()) {
      return List.of();
    }

    List<String> embeddingRanked = rankHighlightCandidatesByEmbedding(
      candidates,
      userId,
      personaId,
      requestId,
      traceId
    );
    if (!embeddingRanked.isEmpty()) {
      return prioritizeRequiredHighlights(embeddingRanked, persona.name());
    }

    return prioritizeRequiredHighlights(candidates, persona.name());
  }

  private List<String> buildHighlightCandidates(
    String content,
    IssueSummaryContextRow issue,
    PersonaResponse persona
  ) {
    String normalizedContent = normalizeHighlightText(content).toLowerCase();
    Set<String> candidates = new LinkedHashSet<>();
    addHighlightCandidate(candidates, persona.name());
    addHighlightCandidates(candidates, issue.keywords());
    if (COMPANY.equals(persona.perspectiveType())) {
      addCompanyHighlightCandidates(candidates, persona);
    } else {
      addPersonHighlightCandidates(candidates, persona);
    }
    addContentPhraseHighlightCandidates(candidates, content);

    return candidates
      .stream()
      .map(this::normalizeHighlightText)
      .filter(this::isUsefulHighlightKeyword)
      .filter(keyword -> normalizedContent.contains(keyword.toLowerCase()))
      .sorted(Comparator.comparingInt(String::length).reversed())
      .limit(MAX_HIGHLIGHT_CANDIDATE_COUNT)
      .toList();
  }

  private List<String> rankHighlightCandidatesByEmbedding(
    List<String> candidates,
    UUID userId,
    UUID personaId,
    String requestId,
    String traceId
  ) {
    try {
      if (!personaService.ensurePersonaEmbedding(userId, personaId)) {
        return List.of();
      }

      AiTextEmbeddingBatchResponse embeddingResponse =
        aiGatewayService.createTextEmbeddingBatch(
          new AiTextEmbeddingBatchRequest(
            candidates,
            AiTextEmbeddingRequest.DEFAULT_EMBEDDING_MODEL,
            HIGHLIGHT_EMBEDDING_VERSION
          ),
          value(requestId).isBlank()
            ? "highlight-embedding-" + personaId
            : requestId + "-highlight-embedding",
          value(traceId).isBlank() ? requestId : traceId,
          userId.toString()
        );

      List<EmbeddedHighlightCandidateRow> embeddedCandidates = new ArrayList<>();
      for (
        int index = 0;
        index < candidates.size() && index < embeddingResponse.embeddings().size();
        index++
      ) {
        embeddedCandidates.add(
          new EmbeddedHighlightCandidateRow(
            candidates.get(index),
            embeddingResponse.embeddings().get(index)
          )
        );
      }

      return repository
        .rankHighlightCandidatesByPersonaEmbedding(personaId, embeddedCandidates)
        .stream()
        .map(HighlightCandidateScoreRow::label)
        .filter(this::isUsefulHighlightKeyword)
        .limit(MAX_HIGHLIGHT_KEYWORD_COUNT)
        .toList();
    } catch (RuntimeException exception) {
      log.warn(
        "[personalized-summary] highlight_embedding_rank_failed personaId={} error={}",
        personaId,
        exception.getMessage()
      );
      return List.of();
    }
  }

  private void addContentPhraseHighlightCandidates(
    Set<String> candidates,
    String content
  ) {
    String normalizedContent = normalizeHighlightText(content);
    if (normalizedContent.isBlank()) {
      return;
    }

    for (String clause : HIGHLIGHT_PHRASE_SPLIT_PATTERN.split(normalizedContent)) {
      List<String> tokens = extractHighlightPhraseTokens(clause);
      for (int size = 4; size >= 2; size--) {
        if (tokens.size() < size) {
          continue;
        }
        for (int start = 0; start <= tokens.size() - size; start++) {
          String candidate = String.join(" ", tokens.subList(start, start + size));
          if (
            candidate.length() <= MAX_HIGHLIGHT_KEYWORD_CHARS &&
            hasStrongHighlightToken(candidate) &&
            normalizedContent.toLowerCase().contains(candidate.toLowerCase())
          ) {
            addHighlightCandidate(candidates, candidate);
          }
        }
      }
    }
  }

  private List<String> extractHighlightPhraseTokens(String clause) {
    List<String> tokens = new ArrayList<>();
    for (String token : HIGHLIGHT_TOKEN_SPLIT_PATTERN.split(clause)) {
      String normalized = normalizeHighlightToken(token);
      if (
        normalized.length() >= 2 &&
        !HIGHLIGHT_PHRASE_STOP_TERMS.contains(normalized.toLowerCase())
      ) {
        tokens.add(normalized);
      }
    }
    return tokens;
  }

  private String normalizeHighlightToken(String token) {
    String normalized = value(token)
      .replaceAll("^[^0-9A-Za-z가-힣]+", "")
      .replaceAll("[^0-9A-Za-z가-힣]+$", "");
    String stripped = normalized.replaceFirst(
      "(으로|에서|에게|부터|까지|처럼|보다|이라면|에서는|은|는|이|가|을|를|와|과|의|도|만|로|에)$",
      ""
    );
    return stripped.isBlank() ? normalized : stripped;
  }

  private boolean hasStrongHighlightToken(String candidate) {
    for (String token : HIGHLIGHT_TOKEN_SPLIT_PATTERN.split(candidate)) {
      String normalized = normalizeHighlightToken(token).toLowerCase();
      if (
        normalized.length() >= 2 &&
        !LOW_SIGNAL_HIGHLIGHT_TERMS.contains(normalized) &&
        !HIGHLIGHT_PHRASE_STOP_TERMS.contains(normalized)
      ) {
        return true;
      }
    }
    return false;
  }

  private List<String> prioritizeRequiredHighlights(
    List<String> rankedKeywords,
    String personaName
  ) {
    String normalizedPersonaName = normalizeHighlightText(personaName);
    LinkedHashSet<String> result = new LinkedHashSet<>();
    if (
      isUsefulHighlightKeyword(normalizedPersonaName) &&
      rankedKeywords
        .stream()
        .anyMatch(keyword -> keyword.equalsIgnoreCase(normalizedPersonaName))
    ) {
      result.add(normalizedPersonaName);
    }
    rankedKeywords.forEach(keyword -> {
      if (result.size() < MAX_HIGHLIGHT_KEYWORD_COUNT) {
        result.add(keyword);
      }
    });
    return new ArrayList<>(result);
  }

  private void addCompanyHighlightCandidates(
    Set<String> candidates,
    PersonaResponse persona
  ) {
    if (persona.companyProfile() == null) {
      return;
    }

    PersonaResponse.CompanyKeywordsResponse keywords = persona.companyProfile()
      .keywords();
    if (keywords == null) {
      return;
    }

    addHighlightOptionLabels(candidates, keywords.industries());
    addHighlightOptionLabels(candidates, keywords.businessModels());
    addHighlightOptionLabels(candidates, keywords.customers());
    addHighlightOptionLabels(candidates, keywords.sensitiveIssues());
    addHighlightOptionLabels(candidates, keywords.risks());
    addHighlightOptionLabels(candidates, keywords.opportunities());
  }

  private void addPersonHighlightCandidates(
    Set<String> candidates,
    PersonaResponse persona
  ) {
    if (persona.jobCategories() != null) {
      addHighlightOptionLabels(candidates, persona.jobCategories().roles());
      addHighlightOptionLabels(candidates, persona.jobCategories().industries());
    }
    addHighlightOptionLabels(candidates, persona.interestTopics());
    addHighlightOptionLabels(candidates, persona.assetTopics());
  }

  private void addHighlightCandidates(
    Set<String> candidates,
    List<String> values
  ) {
    if (values == null || values.isEmpty()) {
      return;
    }
    values.forEach(value -> addHighlightCandidate(candidates, value));
  }

  private void addHighlightOptionLabels(
    Set<String> candidates,
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return;
    }
    options.forEach(option -> addHighlightCandidate(candidates, option.label()));
  }

  private void addHighlightCandidate(Set<String> candidates, String value) {
    String normalized = normalizeHighlightText(value);
    if (isUsefulHighlightKeyword(normalized)) {
      candidates.add(normalized);
    }
  }

  private boolean isUsefulHighlightKeyword(String keyword) {
    if (keyword == null || keyword.isBlank()) {
      return false;
    }
    if (keyword.length() < 2 || keyword.matches("^\\d+$")) {
      return false;
    }
    return !LOW_SIGNAL_HIGHLIGHT_TERMS.contains(keyword.toLowerCase());
  }

  private String normalizeHighlightText(String value) {
    return normalizeWhitespace(value(value));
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

  private String limitEvidenceArticleContent(String value) {
    String normalized = normalizeWhitespace(value(value));
    if (normalized.length() <= MAX_EVIDENCE_ARTICLE_CONTENT_CHARS) {
      return normalized;
    }
    return trimTrailingSummarySeparators(
      normalized.substring(0, MAX_EVIDENCE_ARTICLE_CONTENT_CHARS)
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
