package zigubon.backend.domain.persona.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiTextEmbeddingRequest;
import zigubon.backend.domain.ai.dto.response.AiTextEmbeddingResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.JobCategoriesResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.UserProfileResponse;
import zigubon.backend.domain.auth.service.OnboardingProfileTextBuilder;
import zigubon.backend.domain.auth.service.OnboardingProfileTextBuilder.BuiltProfileText;
import zigubon.backend.domain.persona.dto.request.PersonaRequest;
import zigubon.backend.domain.persona.dto.request.PersonaRequest.SelectedOptionRequest;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;
import zigubon.backend.domain.persona.dto.response.PersonaResponse.CompanyProfileResponse;
import zigubon.backend.domain.persona.dto.response.PersonaResponse.PersonProfileResponse;
import zigubon.backend.domain.persona.dto.response.PersonaResponse.PersonaSummaryResponse;

@Slf4j
@Service
public class PersonaService {

  private static final String USER_ID_PARAM = "userId";
  private static final String PERSONA_ID_PARAM = "personaId";
  private static final String DEFAULT_PERSONA_NAME = "개인 프로필";
  private static final String PERSON = "PERSON";
  private static final String COMPANY = "COMPANY";
  private static final String COMPANY_KEYWORD_SOURCE_AI = "AI";
  private static final String COMPANY_KEYWORD_INDUSTRY = "INDUSTRY";
  private static final String COMPANY_KEYWORD_BUSINESS_MODEL = "BUSINESS_MODEL";
  private static final String COMPANY_KEYWORD_CUSTOMER = "CUSTOMER";
  private static final String COMPANY_KEYWORD_SENSITIVE_ISSUE = "SENSITIVE_ISSUE";
  private static final String COMPANY_KEYWORD_RISK = "RISK";
  private static final String COMPANY_KEYWORD_OPPORTUNITY = "OPPORTUNITY";
  private static final String PERSONA_EMBEDDING_VERSION = "persona-v1";
  private static final int DEFAULT_BACKFILL_LIMIT = 100;
  private static final int MAX_BACKFILL_LIMIT = 500;
  private static final int MAX_COMPANY_CONTEXT_LENGTH = 4000;
  private static final Set<String> PERSPECTIVE_TYPES = Set.of(PERSON, COMPANY);
  private static final Set<String> AGE_GROUPS = Set.of(
    "TEENS",
    "20S",
    "30S",
    "40S",
    "50S",
    "60S_PLUS"
  );
  private static final Set<String> CAREER_STATUSES = Set.of(
    "STUDENT",
    "JOB_SEEKER",
    "EMPLOYED",
    "FREELANCER",
    "SELF_EMPLOYED",
    "STARTUP_PREPARING",
    "STARTUP_EMPLOYEE",
    "UNEMPLOYED",
    "ON_LEAVE",
    "CAREER_TRANSITION",
    "CAREGIVING_HOMEMAKER",
    "RETIRED",
    "OTHER"
  );
  private static final Set<String> EXPLANATION_LEVELS = Set.of(
    "EASY",
    "GENERAL"
  );

  private final NamedParameterJdbcTemplate jdbcTemplate;
  private final OnboardingProfileTextBuilder profileTextBuilder;
  private final AiGatewayService aiGatewayService;

  public PersonaService(
    NamedParameterJdbcTemplate jdbcTemplate,
    OnboardingProfileTextBuilder profileTextBuilder,
    AiGatewayService aiGatewayService
  ) {
    this.jdbcTemplate = jdbcTemplate;
    this.profileTextBuilder = profileTextBuilder;
    this.aiGatewayService = aiGatewayService;
  }

  @Transactional(readOnly = true)
  public List<PersonaResponse> getPersonas(UUID userId) {
    String sql = """
      SELECT id
      FROM user_personas
      WHERE user_id = :userId
        AND is_active = TRUE
      ORDER BY is_default DESC, updated_at DESC, created_at DESC
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of(USER_ID_PARAM, userId),
        (rs, rowNum) -> rs.getObject("id", UUID.class)
      )
      .stream()
      .map(personaId -> getPersona(userId, personaId))
      .toList();
  }

  @Transactional(readOnly = true)
  public PersonaResponse getPersona(UUID userId, UUID personaId) {
    PersonaCoreRow core = findPersonaCore(userId, personaId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "페르소나를 찾을 수 없습니다.")
      );
    return toPersonaResponse(core);
  }

  @Transactional
  public PersonaResponse createPersona(UUID userId, PersonaRequest request) {
    String name = requireName(request == null ? null : request.name());
    String perspectiveType = requirePerspectiveType(
      request == null ? null : request.perspectiveType()
    );
    String explanationLevel = requireExplanationLevel(
      request == null ? null : request.explanationLevel()
    );
    boolean isDefault = countActivePersonas(userId) == 0;

    UUID personaId = insertPersona(
      userId,
      name,
      perspectiveType,
      explanationLevel,
      isDefault
    );
    replacePersonaDetail(personaId, perspectiveType, request);
    refreshPersonaEmbedding(userId, personaId);
    return getPersona(userId, personaId);
  }

  @Transactional
  public PersonaResponse updatePersona(
    UUID userId,
    UUID personaId,
    PersonaRequest request
  ) {
    PersonaCoreRow core = findPersonaCore(userId, personaId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "페르소나를 찾을 수 없습니다.")
      );
    String requestedType = normalizeCode(request == null
      ? null
      : request.perspectiveType());
    if (requestedType != null && !core.perspectiveType().equals(requestedType)) {
      throw badRequest("페르소나 유형은 변경할 수 없습니다.");
    }

    String name = request == null || request.name() == null
      ? core.name()
      : requireName(request.name());
    String explanationLevel = request == null || request.explanationLevel() == null
      ? core.explanationLevel()
      : requireExplanationLevel(request.explanationLevel());

    try {
      jdbcTemplate.update(
        """
          UPDATE user_personas
          SET name = :name,
              explanation_level = :explanationLevel,
              updated_at = NOW()
          WHERE id = :personaId
            AND user_id = :userId
          """,
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue(USER_ID_PARAM, userId)
          .addValue("name", name)
          .addValue("explanationLevel", explanationLevel)
      );
    } catch (DataIntegrityViolationException exception) {
      throw badRequest("이미 사용 중인 페르소나 표시 이름입니다.");
    }

    replacePersonaDetail(personaId, core.perspectiveType(), request);
    refreshPersonaEmbedding(userId, personaId);
    return getPersona(userId, personaId);
  }

  @Transactional
  public void deletePersona(UUID userId, UUID personaId) {
    PersonaCoreRow core = findPersonaCore(userId, personaId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "페르소나를 찾을 수 없습니다.")
      );
    if (core.isDefault()) {
      throw badRequest("기본 페르소나는 삭제할 수 없습니다.");
    }

    jdbcTemplate.update(
      """
        UPDATE user_personas
        SET is_active = FALSE,
            updated_at = NOW()
        WHERE id = :personaId
          AND user_id = :userId
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue(USER_ID_PARAM, userId)
    );
  }

  @Transactional
  public PersonaResponse setDefaultPersona(UUID userId, UUID personaId) {
    findPersonaCore(userId, personaId)
      .filter(PersonaCoreRow::isActive)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "페르소나를 찾을 수 없습니다.")
      );

    jdbcTemplate.update(
      "UPDATE user_personas SET is_default = FALSE, updated_at = NOW() WHERE user_id = :userId",
      Map.of(USER_ID_PARAM, userId)
    );
    jdbcTemplate.update(
      """
        UPDATE user_personas
        SET is_default = TRUE,
            updated_at = NOW()
        WHERE id = :personaId
          AND user_id = :userId
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue(USER_ID_PARAM, userId)
    );
    return getPersona(userId, personaId);
  }

  @Transactional
  public void saveDefaultPersonOnboarding(
    UUID userId,
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding == null || onboarding.userProfile() == null) {
      throw badRequest("온보딩 프로필 정보가 필요합니다.");
    }
    String careerStatus = requireCareerStatus(
      onboarding.userProfile().careerStatus()
    );
    String explanationLevel = requireExplanationLevel(
      onboarding.userProfile().explanationLevel()
    );
    List<SelectedOptionRequest> roles = toPersonaSelections(roleSelections(onboarding));
    requireSelection(roles, "역할 선택이 필요합니다.");
    List<SelectedOptionRequest> interests = toPersonaSelections(
      onboarding.interestTopics()
    );
    requireSelection(interests, "관심 이슈 선택이 필요합니다.");
    String name = requireName(
      normalizeOrDefault(onboarding.personaName(), DEFAULT_PERSONA_NAME)
    );

    UUID personaId = findActivePersonaId(userId, PERSON)
      .orElseGet(() ->
        insertPersona(
          userId,
          name,
          PERSON,
          explanationLevel,
          true
        )
      );

    jdbcTemplate.update(
      "UPDATE user_personas SET is_default = FALSE WHERE user_id = :userId",
      Map.of(USER_ID_PARAM, userId)
    );

    try {
      jdbcTemplate.update(
        """
          UPDATE user_personas
          SET name = :name,
              explanation_level = :explanationLevel,
              is_default = TRUE,
              is_active = TRUE,
              updated_at = NOW()
          WHERE id = :personaId
            AND user_id = :userId
          """,
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue(USER_ID_PARAM, userId)
          .addValue("name", name)
          .addValue("explanationLevel", explanationLevel)
      );
    } catch (DataIntegrityViolationException exception) {
      throw badRequest("이미 사용 중인 페르소나 표시 이름입니다.");
    }
    upsertPersonProfile(personaId, null, careerStatus);
    replacePersonaJobCategories(
      personaId,
      resolveJobCategoryIds(roles, "ROLE", "roles"),
      true
    );
    replacePersonaJobCategories(
      personaId,
      resolveJobCategoryIds(
        toPersonaSelections(industrySelections(onboarding)),
        "INDUSTRY",
        "industries"
      ),
      false
    );
    replacePersonaTopics(
      "persona_interest_topics",
      personaId,
      resolveTopicIds(interests, "INTEREST", "interestTopics")
    );
    replacePersonaTopics(
      "persona_asset_topics",
      personaId,
      resolveTopicIds(
        toPersonaSelections(onboarding.assetTopics()),
        "ASSET",
        "assetTopics"
      )
    );
    jdbcTemplate.update(
      "DELETE FROM company_persona_profiles WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    refreshPersonaEmbedding(userId, personaId);
  }

  @Transactional
  public void saveDefaultCompanyOnboarding(
    UUID userId,
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding == null || onboarding.companyProfile() == null) {
      throw badRequest("회사 프로필 정보가 필요합니다.");
    }
    String companyName = normalizeText(onboarding.companyProfile().companyName());
    if (companyName == null) {
      throw badRequest("회사명이 필요합니다.");
    }
    String companyContext = requireCompanyContext(
      onboarding.companyProfile().companyContext()
    );
    String name = requireName(
      normalizeOrDefault(onboarding.personaName(), companyName)
    );
    String explanationLevel = requireExplanationLevel(
      onboarding.userProfile() == null
        ? "GENERAL"
        : normalizeOrDefault(onboarding.userProfile().explanationLevel(), "GENERAL")
    );

    UUID personaId = findActivePersonaId(userId, COMPANY)
      .orElseGet(() ->
        insertPersona(
          userId,
          name,
          COMPANY,
          explanationLevel,
          true
        )
      );

    jdbcTemplate.update(
      "UPDATE user_personas SET is_default = FALSE WHERE user_id = :userId",
      Map.of(USER_ID_PARAM, userId)
    );

    try {
      jdbcTemplate.update(
        """
          UPDATE user_personas
          SET name = :name,
              explanation_level = :explanationLevel,
              is_default = TRUE,
              is_active = TRUE,
              updated_at = NOW()
          WHERE id = :personaId
            AND user_id = :userId
          """,
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue(USER_ID_PARAM, userId)
          .addValue("name", name)
          .addValue("explanationLevel", explanationLevel)
      );
    } catch (DataIntegrityViolationException exception) {
      throw badRequest("이미 사용 중인 페르소나 표시 이름입니다.");
    }

    upsertCompanyProfile(personaId, companyContext, onboarding.companyProfile().keywords());
    clearPersonDetail(personaId);
    refreshPersonaEmbedding(userId, personaId);
  }

  @Transactional(readOnly = true)
  public OnboardingResponse getDefaultOnboarding(UUID userId) {
    UUID personaId = findDefaultPersonaId(userId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "온보딩 정보를 찾을 수 없습니다.")
      );
    return toOnboardingResponse(getPersona(userId, personaId));
  }

  @Transactional(readOnly = true)
  public OnboardingResponse getDefaultPersonOnboarding(UUID userId) {
    UUID personaId = findDefaultPersonPersonaId(userId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "온보딩 정보를 찾을 수 없습니다.")
      );
    return getPersonOnboarding(userId, personaId);
  }

  @Transactional(readOnly = true)
  public OnboardingResponse getPersonOnboarding(UUID userId, UUID personaId) {
    PersonaResponse persona = getPersona(userId, personaId);
    if (!PERSON.equals(persona.perspectiveType()) || persona.personProfile() == null) {
      throw badRequest("PERSON 페르소나만 온보딩 형식으로 조회할 수 있습니다.");
    }
    return toOnboardingResponse(persona);
  }

  @Transactional(readOnly = true)
  public UUID resolvePersonaId(UUID userId, String personaId) {
    if (personaId == null || personaId.isBlank()) {
      return findDefaultPersonaId(userId)
        .orElseThrow(() ->
          new ResponseStatusException(HttpStatus.NOT_FOUND, "기본 페르소나를 찾을 수 없습니다.")
        );
    }
    try {
      UUID parsedPersonaId = UUID.fromString(personaId);
      findPersonaCore(userId, parsedPersonaId)
        .filter(PersonaCoreRow::isActive)
        .orElseThrow(() ->
          new ResponseStatusException(HttpStatus.NOT_FOUND, "페르소나를 찾을 수 없습니다.")
        );
      return parsedPersonaId;
    } catch (IllegalArgumentException exception) {
      throw badRequest("personaId 형식이 올바르지 않습니다.");
    }
  }

  @Transactional(readOnly = true)
  public PersonaSummaryResponse getPersonaSummary(UUID userId, UUID personaId) {
    PersonaCoreRow core = findPersonaCore(userId, personaId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "페르소나를 찾을 수 없습니다.")
      );
    return new PersonaSummaryResponse(
      core.id().toString(),
      core.name(),
      core.perspectiveType(),
      core.isDefault()
    );
  }

  @Transactional
  public boolean ensurePersonaEmbedding(UUID userId, UUID personaId) {
    return refreshPersonaEmbedding(userId, personaId) !=
    PersonaEmbeddingRefreshStatus.FAILED;
  }

  @Transactional(readOnly = true)
  public String buildPersonaSnapshotHash(UUID userId, UUID personaId) {
    PersonaResponse persona = getPersona(userId, personaId);
    return sha256Hex(buildCanonicalPersona(persona));
  }

  public PersonaEmbeddingBackfillResult backfillPersonaEmbeddings(Integer limit) {
    int normalizedLimit = normalizeBackfillLimit(limit);
    List<PersonaOwnerRow> personas = findPersonaIdsForEmbeddingBackfill(
      normalizedLimit
    );
    int refreshedCount = 0;
    int skippedCount = 0;
    int failedCount = 0;

    for (PersonaOwnerRow persona : personas) {
      PersonaEmbeddingRefreshStatus status = refreshPersonaEmbedding(
        persona.userId(),
        persona.personaId()
      );
      if (status == PersonaEmbeddingRefreshStatus.REFRESHED) {
        refreshedCount++;
      } else if (status == PersonaEmbeddingRefreshStatus.SKIPPED) {
        skippedCount++;
      } else {
        failedCount++;
      }
    }
    return new PersonaEmbeddingBackfillResult(
      personas.size(),
      refreshedCount,
      skippedCount,
      failedCount
    );
  }

  private void replacePersonaDetail(
    UUID personaId,
    String perspectiveType,
    PersonaRequest request
  ) {
    if (PERSON.equals(perspectiveType)) {
      PersonaRequest.PersonProfileRequest profile = request == null
        ? null
        : request.personProfile();
      if (profile == null) {
        throw badRequest("사람 관점 프로필 정보가 필요합니다.");
      }
      upsertPersonProfile(
        personaId,
        normalizeAgeGroup(profile.ageGroup()),
        requireCareerStatus(profile.careerStatus())
      );
      replacePersonaJobCategories(
        personaId,
        resolveJobCategoryIds(roleSelections(request), "ROLE", "roles"),
        true
      );
      replacePersonaJobCategories(
        personaId,
        resolveJobCategoryIds(
          industrySelections(request),
          "INDUSTRY",
          "industries"
        ),
        false
      );
      replacePersonaTopics(
        "persona_interest_topics",
        personaId,
        resolveTopicIds(request.interestTopics(), "INTEREST", "interestTopics")
      );
      replacePersonaTopics(
        "persona_asset_topics",
        personaId,
        resolveTopicIds(request.assetTopics(), "ASSET", "assetTopics")
      );
      clearCompanyDetail(personaId);
      return;
    }

    String companyContext = requireCompanyContext(
      request == null || request.companyProfile() == null
        ? null
        : request.companyProfile().companyContext()
    );
    upsertCompanyProfile(
      personaId,
      companyContext,
      request.companyProfile() == null ? null : request.companyProfile().keywords()
    );
    clearPersonDetail(personaId);
  }

  private UUID insertPersona(
    UUID userId,
    String name,
    String perspectiveType,
    String explanationLevel,
    boolean isDefault
  ) {
    if (isDefault) {
      jdbcTemplate.update(
        "UPDATE user_personas SET is_default = FALSE WHERE user_id = :userId",
        Map.of(USER_ID_PARAM, userId)
      );
    }

    String sql = """
      INSERT INTO user_personas (
        user_id,
        name,
        perspective_type,
        explanation_level,
        is_default,
        is_active,
        created_at,
        updated_at
      )
      VALUES (
        :userId,
        :name,
        :perspectiveType,
        :explanationLevel,
        :isDefault,
        TRUE,
        NOW(),
        NOW()
      )
      RETURNING id
      """;

    try {
      return jdbcTemplate.queryForObject(
        sql,
        new MapSqlParameterSource()
          .addValue(USER_ID_PARAM, userId)
          .addValue("name", name)
          .addValue("perspectiveType", perspectiveType)
          .addValue("explanationLevel", explanationLevel)
          .addValue("isDefault", isDefault),
        UUID.class
      );
    } catch (DataIntegrityViolationException exception) {
      throw badRequest("이미 사용 중인 페르소나 표시 이름입니다.");
    }
  }

  private void upsertPersonProfile(
    UUID personaId,
    String ageGroup,
    String careerStatus
  ) {
    jdbcTemplate.update(
      """
        INSERT INTO person_persona_profiles (
          persona_id,
          age_group,
          career_status,
          created_at,
          updated_at
        )
        VALUES (
          :personaId,
          :ageGroup,
          :careerStatus,
          NOW(),
          NOW()
        )
        ON CONFLICT (persona_id) DO UPDATE
        SET age_group = EXCLUDED.age_group,
            career_status = EXCLUDED.career_status,
            updated_at = NOW()
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue("ageGroup", ageGroup)
        .addValue("careerStatus", careerStatus)
    );
  }

  private void upsertCompanyProfile(
    UUID personaId,
    String companyContext,
    PersonaRequest.CompanyKeywordsRequest keywords
  ) {
    jdbcTemplate.update(
      """
        INSERT INTO company_persona_profiles (
          persona_id,
          company_context,
          context_hash,
          created_at,
          updated_at
        )
        VALUES (
          :personaId,
          :companyContext,
          :contextHash,
          NOW(),
          NOW()
        )
        ON CONFLICT (persona_id) DO UPDATE
        SET company_context = EXCLUDED.company_context,
            context_hash = EXCLUDED.context_hash,
            updated_at = NOW()
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue("companyContext", companyContext)
        .addValue("contextHash", sha256Hex(companyContext))
    );
    replacePersonaCompanyKeywords(personaId, keywords);
  }

  private void upsertCompanyProfile(
    UUID personaId,
    String companyContext,
    SignupOnboardingRequest.CompanyKeywordsRequest keywords
  ) {
    upsertCompanyProfile(personaId, companyContext, toPersonaCompanyKeywords(keywords));
  }

  private PersonaRequest.CompanyKeywordsRequest toPersonaCompanyKeywords(
    SignupOnboardingRequest.CompanyKeywordsRequest keywords
  ) {
    if (keywords == null) {
      return null;
    }
    return new PersonaRequest.CompanyKeywordsRequest(
      toPersonaSelections(keywords.industries()),
      toPersonaSelections(keywords.businessModels()),
      toPersonaSelections(keywords.customers()),
      toPersonaSelections(keywords.sensitiveIssues()),
      toPersonaSelections(keywords.risks()),
      toPersonaSelections(keywords.opportunities())
    );
  }

  private void replacePersonaCompanyKeywords(
    UUID personaId,
    PersonaRequest.CompanyKeywordsRequest keywords
  ) {
    jdbcTemplate.update(
      "DELETE FROM persona_company_keywords WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    if (keywords == null) {
      return;
    }

    insertPersonaCompanyKeywords(
      personaId,
      resolveCompanyKeywordIds(
        keywords.industries(),
        COMPANY_KEYWORD_INDUSTRY,
        "companyKeywords.industries"
      )
    );
    insertPersonaCompanyKeywords(
      personaId,
      resolveCompanyKeywordIds(
        keywords.businessModels(),
        COMPANY_KEYWORD_BUSINESS_MODEL,
        "companyKeywords.businessModels"
      )
    );
    insertPersonaCompanyKeywords(
      personaId,
      resolveCompanyKeywordIds(
        keywords.customers(),
        COMPANY_KEYWORD_CUSTOMER,
        "companyKeywords.customers"
      )
    );
    insertPersonaCompanyKeywords(
      personaId,
      resolveCompanyKeywordIds(
        keywords.sensitiveIssues(),
        COMPANY_KEYWORD_SENSITIVE_ISSUE,
        "companyKeywords.sensitiveIssues"
      )
    );
    insertPersonaCompanyKeywords(
      personaId,
      resolveCompanyKeywordIds(
        keywords.risks(),
        COMPANY_KEYWORD_RISK,
        "companyKeywords.risks"
      )
    );
    insertPersonaCompanyKeywords(
      personaId,
      resolveCompanyKeywordIds(
        keywords.opportunities(),
        COMPANY_KEYWORD_OPPORTUNITY,
        "companyKeywords.opportunities"
      )
    );
  }

  private void insertPersonaCompanyKeywords(
    UUID personaId,
    List<Long> companyKeywordIds
  ) {
    for (Long companyKeywordId : companyKeywordIds) {
      jdbcTemplate.update(
        """
          INSERT INTO persona_company_keywords (
            persona_id,
            company_keyword_id,
            source,
            created_at
          )
          VALUES (
            :personaId,
            :companyKeywordId,
            :source,
            NOW()
          )
          ON CONFLICT (persona_id, company_keyword_id) DO UPDATE
          SET source = EXCLUDED.source
          """,
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue("companyKeywordId", companyKeywordId)
          .addValue("source", COMPANY_KEYWORD_SOURCE_AI)
      );
    }
  }

  private List<Long> resolveCompanyKeywordIds(
    List<SelectedOptionRequest> selections,
    String category,
    String fieldName
  ) {
    if (selections == null || selections.isEmpty()) {
      return List.of();
    }

    List<String> codes = selections
      .stream()
      .map(SelectedOptionRequest::code)
      .map(this::value)
      .filter(code -> !code.isBlank())
      .map(code -> code.toUpperCase(Locale.ROOT))
      .distinct()
      .toList();
    List<String> labels = selections
      .stream()
      .map(SelectedOptionRequest::label)
      .map(this::value)
      .filter(label -> !label.isBlank())
      .map(label -> label.toLowerCase(Locale.ROOT))
      .distinct()
      .toList();

    if (codes.isEmpty() && labels.isEmpty()) {
      return List.of();
    }

    List<Long> ids = jdbcTemplate.query(
      """
        SELECT id
        FROM company_keywords
        WHERE category = :category
          AND is_active = TRUE
          AND (
            UPPER(code) IN (:codes)
            OR LOWER(name_ko) IN (:labels)
          )
        ORDER BY sort_order, name_ko
        """,
      new MapSqlParameterSource()
        .addValue("category", category)
        .addValue("codes", codes.isEmpty() ? List.of("__NO_CODE__") : codes)
        .addValue("labels", labels.isEmpty() ? List.of("__no_label__") : labels),
      (rs, rowNum) -> rs.getLong("id")
    );

    int requestedCount = (int) selections
      .stream()
      .filter(selection ->
        !value(selection.code()).isBlank() || !value(selection.label()).isBlank()
      )
      .count();
    if (ids.size() != requestedCount) {
      throw badRequest(fieldName + "에 지원하지 않는 회사 키워드가 포함되어 있습니다.");
    }
    return ids;
  }

  private void clearPersonDetail(UUID personaId) {
    jdbcTemplate.update(
      "DELETE FROM person_persona_profiles WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    jdbcTemplate.update(
      "DELETE FROM persona_job_categories WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    jdbcTemplate.update(
      "DELETE FROM persona_interest_topics WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    jdbcTemplate.update(
      "DELETE FROM persona_asset_topics WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
  }

  private void clearCompanyDetail(UUID personaId) {
    jdbcTemplate.update(
      "DELETE FROM company_persona_profiles WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    jdbcTemplate.update(
      "DELETE FROM persona_company_keywords WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
  }

  private void replacePersonaJobCategories(
    UUID personaId,
    List<Long> categoryIds,
    boolean deleteExisting
  ) {
    if (deleteExisting) {
      jdbcTemplate.update(
        "DELETE FROM persona_job_categories WHERE persona_id = :personaId",
        Map.of(PERSONA_ID_PARAM, personaId)
      );
    }
    for (Long categoryId : categoryIds) {
      jdbcTemplate.update(
        """
          INSERT INTO persona_job_categories (
            persona_id,
            job_category_id,
            created_at
          )
          VALUES (
            :personaId,
            :categoryId,
            NOW()
          )
          ON CONFLICT (persona_id, job_category_id) DO NOTHING
          """,
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue("categoryId", categoryId)
      );
    }
  }

  private void replacePersonaTopics(
    String tableName,
    UUID personaId,
    List<Long> topicIds
  ) {
    jdbcTemplate.update(
      "DELETE FROM " + tableName + " WHERE persona_id = :personaId",
      Map.of(PERSONA_ID_PARAM, personaId)
    );
    for (Long topicId : topicIds) {
      jdbcTemplate.update(
        """
          INSERT INTO %s (
            persona_id,
            topic_id,
            created_at
          )
          VALUES (
            :personaId,
            :topicId,
            NOW()
          )
          ON CONFLICT (persona_id, topic_id) DO NOTHING
          """.formatted(tableName),
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue("topicId", topicId)
      );
    }
  }

  private PersonaEmbeddingRefreshStatus refreshPersonaEmbedding(
    UUID userId,
    UUID personaId
  ) {
    try {
      PersonaResponse persona = getPersona(userId, personaId);
      BuiltProfileText profileText = buildPersonaEmbeddingText(persona);
      boolean unchanged = findPersonaEmbeddingHash(personaId)
        .filter(profileText.embeddingHash()::equals)
        .isPresent();
      if (unchanged) {
        log.info(
          "[persona-embedding] skipped personaId={} reason=hash_unchanged",
          personaId
        );
        return PersonaEmbeddingRefreshStatus.SKIPPED;
      }

      AiTextEmbeddingResponse embeddingResponse =
        aiGatewayService.createTextEmbedding(
          new AiTextEmbeddingRequest(
            profileText.embeddingText(),
            AiTextEmbeddingRequest.DEFAULT_EMBEDDING_MODEL,
            PERSONA_EMBEDDING_VERSION
          ),
          "persona-embedding-" + personaId,
          "persona-embedding-" + personaId,
          userId.toString()
        );
      upsertPersonaEmbedding(
        personaId,
        embeddingResponse.embedding(),
        profileText.embeddingText(),
        profileText.embeddingHash(),
        PERSONA_EMBEDDING_VERSION,
        normalizeOrDefault(
          embeddingResponse.model(),
          AiTextEmbeddingRequest.DEFAULT_EMBEDDING_MODEL
        )
      );
      log.info("[persona-embedding] refreshed personaId={}", personaId);
      return PersonaEmbeddingRefreshStatus.REFRESHED;
    } catch (RuntimeException exception) {
      log.warn(
        "[persona-embedding] refresh_failed personaId={} error={}",
        personaId,
        exception.getMessage(),
        exception
      );
      return PersonaEmbeddingRefreshStatus.FAILED;
    }
  }

  private BuiltProfileText buildPersonaEmbeddingText(PersonaResponse persona) {
    if (COMPANY.equals(persona.perspectiveType())) {
      String context = persona.companyProfile() == null
        ? ""
        : value(persona.companyProfile().companyContext());
      String text = String.join(
        "\n",
        "기업 프로필",
        "회사명 또는 페르소나 이름: " + persona.name(),
        "회사 설명: " + context,
        companyKeywordText(persona),
        "추천 관점: 회사의 사업 기회, 규제 리스크, 고객 시장 변화, 경쟁 환경과 관련된 뉴스 이슈를 우선한다."
      );
      return new BuiltProfileText(text, sha256Hex(text));
    }
    OnboardingResponse onboarding = toOnboardingResponse(persona);
    String text = String.join(
      "\n",
      "개인 사용자 프로필",
      profileTextBuilder.buildEmbeddingText(onboarding),
      "추천 관점: 사용자의 커리어, 산업 관심, 투자 관심과 관련된 뉴스 이슈를 우선한다."
    );
    return new BuiltProfileText(text, profileTextBuilder.buildEmbeddingHash(text));
  }

  private void upsertPersonaEmbedding(
    UUID personaId,
    List<Double> embedding,
    String embeddingText,
    String embeddingHash,
    String embeddingVersion,
    String embeddingModel
  ) {
    jdbcTemplate.update(
      """
        INSERT INTO persona_embeddings (
          persona_id,
          embedding,
          embedding_text,
          embedding_hash,
          embedding_version,
          embedding_model,
          created_at,
          updated_at
        )
        VALUES (
          :personaId,
          CAST(:embedding AS vector),
          :embeddingText,
          :embeddingHash,
          :embeddingVersion,
          :embeddingModel,
          NOW(),
          NOW()
        )
        ON CONFLICT (persona_id) DO UPDATE
        SET embedding = EXCLUDED.embedding,
            embedding_text = EXCLUDED.embedding_text,
            embedding_hash = EXCLUDED.embedding_hash,
            embedding_version = EXCLUDED.embedding_version,
            embedding_model = EXCLUDED.embedding_model,
            updated_at = NOW()
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue("embedding", toVectorLiteral(embedding))
        .addValue("embeddingText", embeddingText)
        .addValue("embeddingHash", embeddingHash)
        .addValue("embeddingVersion", embeddingVersion)
        .addValue("embeddingModel", embeddingModel)
    );
  }

  private java.util.Optional<String> findPersonaEmbeddingHash(UUID personaId) {
    return jdbcTemplate
      .query(
        """
          SELECT embedding_hash
          FROM persona_embeddings
          WHERE persona_id = :personaId
          """,
        Map.of(PERSONA_ID_PARAM, personaId),
        (rs, rowNum) -> rs.getString("embedding_hash")
      )
      .stream()
      .findFirst();
  }

  private java.util.Optional<UUID> findDefaultPersonPersonaId(UUID userId) {
    return findDefaultPersonaId(userId, PERSON);
  }

  private java.util.Optional<UUID> findActivePersonaId(
    UUID userId,
    String perspectiveType
  ) {
    return jdbcTemplate
      .query(
        """
          SELECT id
          FROM user_personas
          WHERE user_id = :userId
            AND perspective_type = :perspectiveType
            AND is_active = TRUE
          ORDER BY is_default DESC, updated_at DESC, created_at DESC
          LIMIT 1
          """,
        new MapSqlParameterSource()
          .addValue(USER_ID_PARAM, userId)
          .addValue("perspectiveType", perspectiveType),
        (rs, rowNum) -> rs.getObject("id", UUID.class)
      )
      .stream()
      .findFirst();
  }

  private java.util.Optional<UUID> findDefaultPersonaId(UUID userId) {
    return findDefaultPersonaId(userId, null);
  }

  private java.util.Optional<UUID> findDefaultPersonaId(
    UUID userId,
    String perspectiveType
  ) {
    String typeClause = perspectiveType == null
      ? ""
      : "AND perspective_type = :perspectiveType";
    MapSqlParameterSource params = new MapSqlParameterSource()
      .addValue(USER_ID_PARAM, userId);
    if (perspectiveType != null) {
      params.addValue("perspectiveType", perspectiveType);
    }
    return jdbcTemplate
      .query(
        """
          SELECT id
          FROM user_personas
          WHERE user_id = :userId
            AND is_default = TRUE
            AND is_active = TRUE
            %s
          LIMIT 1
          """.formatted(typeClause),
        params,
        (rs, rowNum) -> rs.getObject("id", UUID.class)
      )
      .stream()
      .findFirst();
  }

  private java.util.Optional<PersonaCoreRow> findPersonaCore(
    UUID userId,
    UUID personaId
  ) {
    return jdbcTemplate
      .query(
        """
          SELECT
            id,
            user_id,
            name,
            perspective_type,
            explanation_level,
            is_default,
            is_active
          FROM user_personas
          WHERE id = :personaId
            AND user_id = :userId
          """,
        new MapSqlParameterSource()
          .addValue(PERSONA_ID_PARAM, personaId)
          .addValue(USER_ID_PARAM, userId),
        (rs, rowNum) -> new PersonaCoreRow(
          rs.getObject("id", UUID.class),
          rs.getObject("user_id", UUID.class),
          rs.getString("name"),
          rs.getString("perspective_type"),
          rs.getString("explanation_level"),
          rs.getBoolean("is_default"),
          rs.getBoolean("is_active")
        )
      )
      .stream()
      .findFirst();
  }

  private PersonaResponse toPersonaResponse(PersonaCoreRow core) {
    return new PersonaResponse(
      core.id().toString(),
      core.userId().toString(),
      core.name(),
      core.perspectiveType(),
      core.explanationLevel(),
      core.isDefault(),
      core.isActive(),
      findPersonProfile(core.id()).orElse(null),
      findCompanyProfile(core.id()).orElse(null),
      new PersonaResponse.JobCategoriesResponse(
        findJobCategoryOptions(core.id(), "ROLE"),
        findJobCategoryOptions(core.id(), "INDUSTRY")
      ),
      findTopicOptions(core.id(), "persona_interest_topics", "INTEREST"),
      findTopicOptions(core.id(), "persona_asset_topics", "ASSET")
    );
  }

  private java.util.Optional<PersonProfileResponse> findPersonProfile(
    UUID personaId
  ) {
    return jdbcTemplate
      .query(
        """
          SELECT age_group, career_status
          FROM person_persona_profiles
          WHERE persona_id = :personaId
          """,
        Map.of(PERSONA_ID_PARAM, personaId),
        (rs, rowNum) -> new PersonProfileResponse(
          rs.getString("age_group"),
          rs.getString("career_status")
        )
      )
      .stream()
      .findFirst();
  }

  private java.util.Optional<CompanyProfileResponse> findCompanyProfile(
    UUID personaId
  ) {
    return jdbcTemplate
      .query(
        """
          SELECT company_context, context_hash
          FROM company_persona_profiles
          WHERE persona_id = :personaId
          """,
        Map.of(PERSONA_ID_PARAM, personaId),
        (rs, rowNum) -> new CompanyProfileResponse(
          rs.getString("company_context"),
          rs.getString("context_hash"),
          findCompanyKeywords(personaId)
        )
      )
      .stream()
      .findFirst();
  }

  private PersonaResponse.CompanyKeywordsResponse findCompanyKeywords(
    UUID personaId
  ) {
    return new PersonaResponse.CompanyKeywordsResponse(
      findCompanyKeywordOptions(personaId, COMPANY_KEYWORD_INDUSTRY),
      findCompanyKeywordOptions(personaId, COMPANY_KEYWORD_BUSINESS_MODEL),
      findCompanyKeywordOptions(personaId, COMPANY_KEYWORD_CUSTOMER),
      findCompanyKeywordOptions(personaId, COMPANY_KEYWORD_SENSITIVE_ISSUE),
      findCompanyKeywordOptions(personaId, COMPANY_KEYWORD_RISK),
      findCompanyKeywordOptions(personaId, COMPANY_KEYWORD_OPPORTUNITY)
    );
  }

  private List<PersonaResponse.SelectedOptionResponse> findCompanyKeywordOptions(
    UUID personaId,
    String category
  ) {
    return jdbcTemplate.query(
      """
        SELECT ck.code, ck.name_ko
        FROM persona_company_keywords pck
        JOIN company_keywords ck ON ck.id = pck.company_keyword_id
        WHERE pck.persona_id = :personaId
          AND ck.category = :category
          AND ck.is_active = TRUE
        ORDER BY ck.sort_order, ck.name_ko
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue("category", category),
      (rs, rowNum) -> new PersonaResponse.SelectedOptionResponse(
        rs.getString("code"),
        rs.getString("name_ko")
      )
    );
  }

  private List<PersonaResponse.SelectedOptionResponse> findJobCategoryOptions(
    UUID personaId,
    String categoryType
  ) {
    return jdbcTemplate.query(
      """
        SELECT jc.code, jc.name_ko
        FROM persona_job_categories pjc
        JOIN job_categories jc ON jc.id = pjc.job_category_id
        WHERE pjc.persona_id = :personaId
          AND jc.category_type = :categoryType
          AND jc.is_active = TRUE
        ORDER BY jc.sort_order, jc.name_ko
        """,
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue("categoryType", categoryType),
      (rs, rowNum) -> new PersonaResponse.SelectedOptionResponse(
        rs.getString("code"),
        rs.getString("name_ko")
      )
    );
  }

  private List<PersonaResponse.SelectedOptionResponse> findTopicOptions(
    UUID personaId,
    String tableName,
    String category
  ) {
    return jdbcTemplate.query(
      """
        SELECT t.code, t.name_ko
        FROM %s pt
        JOIN topics t ON t.id = pt.topic_id
        WHERE pt.persona_id = :personaId
          AND t.category = :category
          AND t.is_active = TRUE
        ORDER BY t.sort_order, t.name_ko
        """.formatted(tableName),
      new MapSqlParameterSource()
        .addValue(PERSONA_ID_PARAM, personaId)
        .addValue("category", category),
      (rs, rowNum) -> new PersonaResponse.SelectedOptionResponse(
        rs.getString("code"),
        rs.getString("name_ko")
      )
    );
  }

  private List<Long> resolveJobCategoryIds(
    List<SelectedOptionRequest> selections,
    String categoryType,
    String fieldName
  ) {
    List<String> codes = selectedCodes(selections);
    if (codes.isEmpty()) {
      return List.of();
    }
    return resolveIds(
      """
        SELECT id, code
        FROM job_categories
        WHERE code IN (:codes)
          AND category_type = :categoryType
          AND is_active = TRUE
        """,
      new MapSqlParameterSource()
        .addValue("codes", codes)
        .addValue("categoryType", categoryType),
      codes,
      fieldName
    );
  }

  private List<Long> resolveTopicIds(
    List<SelectedOptionRequest> selections,
    String category,
    String fieldName
  ) {
    List<String> codes = selectedCodes(selections);
    if (codes.isEmpty()) {
      return List.of();
    }
    return resolveIds(
      """
        SELECT id, code
        FROM topics
        WHERE code IN (:codes)
          AND category = :category
          AND is_active = TRUE
        """,
      new MapSqlParameterSource()
        .addValue("codes", codes)
        .addValue("category", category),
      codes,
      fieldName
    );
  }

  private List<Long> resolveIds(
    String sql,
    MapSqlParameterSource parameters,
    List<String> requestedCodes,
    String fieldName
  ) {
    Map<String, Long> idByCode = jdbcTemplate
      .query(
        sql,
        parameters,
        (rs, rowNum) -> Map.entry(rs.getString("code"), rs.getLong("id"))
      )
      .stream()
      .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    List<String> missingCodes = requestedCodes
      .stream()
      .filter(code -> !idByCode.containsKey(code))
      .toList();
    if (!missingCodes.isEmpty()) {
      throw badRequest(
        "지원하지 않는 온보딩 코드입니다. field=" +
        fieldName +
        ", codes=" +
        String.join(",", missingCodes)
      );
    }
    return requestedCodes.stream().map(idByCode::get).toList();
  }

  private OnboardingResponse toOnboardingResponse(PersonaResponse persona) {
    if (COMPANY.equals(persona.perspectiveType())) {
      return new OnboardingResponse(
        null,
        new JobCategoriesResponse(List.of(), List.of()),
        List.of(),
        List.of(),
        persona.perspectiveType(),
        persona.name(),
        persona.companyProfile() == null
          ? null
          : new OnboardingResponse.CompanyProfileResponse(
            persona.companyProfile().companyContext(),
            persona.companyProfile().contextHash(),
            toOnboardingCompanyKeywords(persona.companyProfile().keywords())
          )
      );
    }
    return new OnboardingResponse(
      new UserProfileResponse(
        persona.personProfile().careerStatus(),
        persona.explanationLevel()
      ),
      new JobCategoriesResponse(
        toOnboardingOptions(persona.jobCategories().roles()),
        toOnboardingOptions(persona.jobCategories().industries())
      ),
      toOnboardingOptions(persona.interestTopics()),
      toOnboardingOptions(persona.assetTopics()),
      persona.perspectiveType(),
      persona.name(),
      null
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

  private OnboardingResponse.CompanyKeywordsResponse toOnboardingCompanyKeywords(
    PersonaResponse.CompanyKeywordsResponse keywords
  ) {
    if (keywords == null) {
      return new OnboardingResponse.CompanyKeywordsResponse(
        List.of(),
        List.of(),
        List.of(),
        List.of(),
        List.of(),
        List.of()
      );
    }
    return new OnboardingResponse.CompanyKeywordsResponse(
      toOnboardingOptions(keywords.industries()),
      toOnboardingOptions(keywords.businessModels()),
      toOnboardingOptions(keywords.customers()),
      toOnboardingOptions(keywords.sensitiveIssues()),
      toOnboardingOptions(keywords.risks()),
      toOnboardingOptions(keywords.opportunities())
    );
  }

  private String companyKeywordText(PersonaResponse persona) {
    return String.join(
      "\n",
      "회사 산업 키워드: " + labels(companyKeywordIndustries(persona)),
      "사업 모델 키워드: " + labels(companyKeywordBusinessModels(persona)),
      "고객군 키워드: " + labels(companyKeywordCustomers(persona)),
      "민감 이슈 키워드: " + labels(companyKeywordSensitiveIssues(persona)),
      "리스크 키워드: " + labels(companyKeywordRisks(persona)),
      "기회 키워드: " + labels(companyKeywordOpportunities(persona))
    );
  }

  private String labels(List<PersonaResponse.SelectedOptionResponse> options) {
    if (options == null || options.isEmpty()) {
      return "";
    }
    return options
      .stream()
      .map(PersonaResponse.SelectedOptionResponse::label)
      .map(this::value)
      .filter(label -> !label.isBlank())
      .distinct()
      .collect(Collectors.joining(", "));
  }

  private List<PersonaResponse.SelectedOptionResponse> companyKeywordIndustries(
    PersonaResponse persona
  ) {
    return persona.companyProfile() == null ||
      persona.companyProfile().keywords() == null
      ? List.of()
      : persona.companyProfile().keywords().industries();
  }

  private List<PersonaResponse.SelectedOptionResponse> companyKeywordBusinessModels(
    PersonaResponse persona
  ) {
    return persona.companyProfile() == null ||
      persona.companyProfile().keywords() == null
      ? List.of()
      : persona.companyProfile().keywords().businessModels();
  }

  private List<PersonaResponse.SelectedOptionResponse> companyKeywordCustomers(
    PersonaResponse persona
  ) {
    return persona.companyProfile() == null ||
      persona.companyProfile().keywords() == null
      ? List.of()
      : persona.companyProfile().keywords().customers();
  }

  private List<PersonaResponse.SelectedOptionResponse> companyKeywordSensitiveIssues(
    PersonaResponse persona
  ) {
    return persona.companyProfile() == null ||
      persona.companyProfile().keywords() == null
      ? List.of()
      : persona.companyProfile().keywords().sensitiveIssues();
  }

  private List<PersonaResponse.SelectedOptionResponse> companyKeywordRisks(
    PersonaResponse persona
  ) {
    return persona.companyProfile() == null ||
      persona.companyProfile().keywords() == null
      ? List.of()
      : persona.companyProfile().keywords().risks();
  }

  private List<PersonaResponse.SelectedOptionResponse> companyKeywordOpportunities(
    PersonaResponse persona
  ) {
    return persona.companyProfile() == null ||
      persona.companyProfile().keywords() == null
      ? List.of()
      : persona.companyProfile().keywords().opportunities();
  }

  private String buildCanonicalPersona(PersonaResponse persona) {
    if (COMPANY.equals(persona.perspectiveType())) {
      return String.join(
        "\n",
        "persona_id=" + persona.id(),
        "name=" + value(persona.name()),
        "perspective_type=" + persona.perspectiveType(),
        "explanation_level=" + value(persona.explanationLevel()),
        "company_context=" + value(persona.companyProfile() == null
            ? ""
            : persona.companyProfile().companyContext()),
        "context_hash=" + value(persona.companyProfile() == null
            ? ""
            : persona.companyProfile().contextHash()),
        "company_industries=" + canonicalCodes(companyKeywordIndustries(persona)),
        "company_business_models=" + canonicalCodes(companyKeywordBusinessModels(persona)),
        "company_customers=" + canonicalCodes(companyKeywordCustomers(persona)),
        "company_sensitive_issues=" + canonicalCodes(companyKeywordSensitiveIssues(persona)),
        "company_risks=" + canonicalCodes(companyKeywordRisks(persona)),
        "company_opportunities=" + canonicalCodes(companyKeywordOpportunities(persona))
      );
    }
    return String.join(
      "\n",
      "persona_id=" + persona.id(),
      "name=" + value(persona.name()),
      "perspective_type=" + persona.perspectiveType(),
      "age_group=" + value(persona.personProfile() == null
          ? ""
          : persona.personProfile().ageGroup()),
      "career_status=" + value(persona.personProfile() == null
          ? ""
          : persona.personProfile().careerStatus()),
      "explanation_level=" + value(persona.explanationLevel()),
      "roles=" + canonicalCodes(persona.jobCategories().roles()),
      "industries=" + canonicalCodes(persona.jobCategories().industries()),
      "interest_topics=" + canonicalCodes(persona.interestTopics()),
      "asset_topics=" + canonicalCodes(persona.assetTopics())
    );
  }

  private String canonicalCodes(
    List<PersonaResponse.SelectedOptionResponse> options
  ) {
    if (options == null || options.isEmpty()) {
      return "";
    }
    return options
      .stream()
      .map(PersonaResponse.SelectedOptionResponse::code)
      .map(this::value)
      .filter(code -> !code.isBlank())
      .sorted()
      .distinct()
      .toList()
      .toString();
  }

  private int countActivePersonas(UUID userId) {
    Integer count = jdbcTemplate.queryForObject(
      """
        SELECT COUNT(*)
        FROM user_personas
        WHERE user_id = :userId
          AND is_active = TRUE
        """,
      Map.of(USER_ID_PARAM, userId),
      Integer.class
    );
    return count == null ? 0 : count;
  }

  private List<PersonaOwnerRow> findPersonaIdsForEmbeddingBackfill(int limit) {
    return jdbcTemplate.query(
      """
        SELECT
          user_personas.id AS persona_id,
          user_personas.user_id
        FROM user_personas
        LEFT JOIN persona_embeddings
          ON persona_embeddings.persona_id = user_personas.id
        WHERE user_personas.is_active = TRUE
        ORDER BY persona_embeddings.updated_at ASC NULLS FIRST,
                 user_personas.updated_at ASC,
                 user_personas.id ASC
        LIMIT :limit
        """,
      Map.of("limit", limit),
      (rs, rowNum) -> new PersonaOwnerRow(
        rs.getObject("persona_id", UUID.class),
        rs.getObject("user_id", UUID.class)
      )
    );
  }

  private int normalizeBackfillLimit(Integer limit) {
    if (limit == null) {
      return DEFAULT_BACKFILL_LIMIT;
    }
    if (limit < 1) {
      return 1;
    }
    return Math.min(limit, MAX_BACKFILL_LIMIT);
  }

  private List<SelectedOptionRequest> roleSelections(PersonaRequest request) {
    if (request == null || request.jobCategories() == null) {
      return List.of();
    }
    return request.jobCategories().roles();
  }

  private List<SelectedOptionRequest> industrySelections(PersonaRequest request) {
    if (request == null || request.jobCategories() == null) {
      return List.of();
    }
    return request.jobCategories().industries();
  }

  private List<SignupOnboardingRequest.SelectedOptionRequest> roleSelections(
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding.jobCategories() == null) {
      return List.of();
    }
    return onboarding.jobCategories().roles();
  }

  private List<SignupOnboardingRequest.SelectedOptionRequest> industrySelections(
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding.jobCategories() == null) {
      return List.of();
    }
    return onboarding.jobCategories().industries();
  }

  private List<SelectedOptionRequest> toPersonaSelections(
    List<SignupOnboardingRequest.SelectedOptionRequest> selections
  ) {
    if (selections == null || selections.isEmpty()) {
      return List.of();
    }
    return selections
      .stream()
      .map(selection -> new SelectedOptionRequest(
        selection == null ? null : selection.code(),
        selection == null ? null : selection.label()
      ))
      .toList();
  }

  private List<String> selectedCodes(List<SelectedOptionRequest> selections) {
    if (selections == null || selections.isEmpty()) {
      return List.of();
    }
    LinkedHashSet<String> codes = new LinkedHashSet<>();
    for (SelectedOptionRequest selection : selections) {
      if (selection == null) {
        continue;
      }
      String code = normalizeCode(selection.code());
      if (code != null) {
        codes.add(code);
      }
    }
    return new ArrayList<>(codes);
  }

  private void requireSelection(
    List<SelectedOptionRequest> selections,
    String message
  ) {
    if (selectedCodes(selections).isEmpty()) {
      throw badRequest(message);
    }
  }

  private String requireName(String value) {
    String normalized = normalizeText(value);
    if (normalized == null) {
      throw badRequest("페르소나 표시 이름이 필요합니다.");
    }
    if (normalized.length() > 80) {
      throw badRequest("페르소나 표시 이름은 80자 이하여야 합니다.");
    }
    return normalized;
  }

  private String requirePerspectiveType(String value) {
    String normalized = requireCode(value, "페르소나 유형이 필요합니다.");
    if (!PERSPECTIVE_TYPES.contains(normalized)) {
      throw badRequest("지원하지 않는 페르소나 유형입니다.");
    }
    return normalized;
  }

  private String requireExplanationLevel(String value) {
    String normalized = requireCode(value, "설명 방식이 필요합니다.");
    if (!EXPLANATION_LEVELS.contains(normalized)) {
      throw badRequest("지원하지 않는 설명 난이도입니다.");
    }
    return normalized;
  }

  private String requireCareerStatus(String value) {
    String normalized = requireCode(value, "커리어 상태가 필요합니다.");
    if (!CAREER_STATUSES.contains(normalized)) {
      throw badRequest("지원하지 않는 커리어 상태입니다.");
    }
    return normalized;
  }

  private String normalizeAgeGroup(String value) {
    String normalized = normalizeCode(value);
    if (normalized == null) {
      return null;
    }
    if (!AGE_GROUPS.contains(normalized)) {
      throw badRequest("지원하지 않는 나이대입니다.");
    }
    return normalized;
  }

  private String requireCompanyContext(String value) {
    String normalized = normalizeText(value);
    if (normalized == null) {
      throw badRequest("회사 설명이 필요합니다.");
    }
    if (normalized.length() > MAX_COMPANY_CONTEXT_LENGTH) {
      throw badRequest("회사 설명은 4000자 이하여야 합니다.");
    }
    return normalized;
  }

  private String requireCode(String value, String message) {
    String normalized = normalizeCode(value);
    if (normalized == null) {
      throw badRequest(message);
    }
    return normalized;
  }

  private String normalizeCode(String value) {
    String normalized = normalizeText(value);
    return normalized == null ? null : normalized.toUpperCase(Locale.ROOT);
  }

  private String normalizeOrDefault(String value, String defaultValue) {
    String normalized = normalizeText(value);
    return normalized == null ? defaultValue : normalized;
  }

  private String normalizeText(String value) {
    if (value == null) {
      return null;
    }
    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }

  private String value(String value) {
    return value == null ? "" : value.trim();
  }

  private String toVectorLiteral(List<Double> embedding) {
    if (embedding == null || embedding.isEmpty()) {
      throw new IllegalArgumentException("embedding is required.");
    }
    return embedding
      .stream()
      .map(this::formatVectorValue)
      .collect(Collectors.joining(",", "[", "]"));
  }

  private String formatVectorValue(Double value) {
    if (value == null || !Double.isFinite(value)) {
      throw new IllegalArgumentException("embedding contains invalid value.");
    }
    return value.toString();
  }

  private ResponseStatusException badRequest(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  private String sha256Hex(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value(value).getBytes(StandardCharsets.UTF_8));
      StringBuilder builder = new StringBuilder(hash.length * 2);
      for (byte item : hash) {
        builder.append("%02x".formatted(item));
      }
      return builder.toString();
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is not available.", exception);
    }
  }

  private record PersonaCoreRow(
    UUID id,
    UUID userId,
    String name,
    String perspectiveType,
    String explanationLevel,
    boolean isDefault,
    boolean isActive
  ) {}

  private record PersonaOwnerRow(UUID personaId, UUID userId) {}

  private enum PersonaEmbeddingRefreshStatus {
    REFRESHED,
    SKIPPED,
    FAILED,
  }

  public record PersonaEmbeddingBackfillResult(
    int targetCount,
    int createdOrUpdatedCount,
    int skippedCount,
    int failedCount
  ) {}
}
