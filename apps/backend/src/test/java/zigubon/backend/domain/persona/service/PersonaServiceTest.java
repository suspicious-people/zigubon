package zigubon.backend.domain.persona.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiTextEmbeddingRequest;
import zigubon.backend.domain.ai.dto.response.AiTextEmbeddingResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.persona.dto.request.PersonaRequest;
import zigubon.backend.domain.persona.dto.request.PersonaRequest.CompanyProfileRequest;
import zigubon.backend.domain.persona.dto.request.PersonaRequest.JobCategoriesRequest;
import zigubon.backend.domain.persona.dto.request.PersonaRequest.PersonProfileRequest;
import zigubon.backend.domain.persona.dto.request.PersonaRequest.SelectedOptionRequest;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;

@ActiveProfiles("test")
@SpringBootTest
@Transactional
class PersonaServiceTest {

  @Autowired
  private PersonaService personaService;

  @Autowired
  private NamedParameterJdbcTemplate jdbcTemplate;

  @MockBean
  private AiGatewayService aiGatewayService;

  @BeforeEach
  void setUp() {
    when(
      aiGatewayService.createTextEmbedding(
        any(AiTextEmbeddingRequest.class),
        anyString(),
        anyString(),
        anyString()
      )
    )
      .thenReturn(
        new AiTextEmbeddingResponse(
          IntStream
            .range(0, 1024)
            .mapToObj(index -> index == 0 ? 0.1 : 0.0)
            .toList(),
          "test-embedding-model",
          1024
        )
      );
  }

  @Test
  void createsCompanyPersonaWithDisplayNameAndContextEmbedding() {
    UUID userId = insertUser();
    String companyContext =
      "우리 회사는 글로벌 물류 SaaS를 운영하고 환율, 항만 파업, 클라우드 비용에 민감합니다.";

    PersonaResponse response = personaService.createPersona(
      userId,
      new PersonaRequest(
        "우리 회사 관점",
        "COMPANY",
        "GENERAL",
        null,
        new CompanyProfileRequest(
          companyContext,
          new PersonaRequest.CompanyKeywordsRequest(
            List.of(new SelectedOptionRequest("COMMERCE_RETAIL", "커머스/유통")),
            List.of(new SelectedOptionRequest("B2B_SERVICE", "B2B 서비스")),
            List.of(new SelectedOptionRequest("ENTERPRISE_CUSTOMER", "기업 고객")),
            List.of(),
            List.of(new SelectedOptionRequest("FX_RAW_MATERIAL", "환율/원자재 리스크")),
            List.of(new SelectedOptionRequest("GLOBAL_EXPANSION", "글로벌 진출"))
          )
        ),
        null,
        List.of(),
        List.of()
      )
    );

    assertThat(response.name()).isEqualTo("우리 회사 관점");
    assertThat(response.perspectiveType()).isEqualTo("COMPANY");
    assertThat(response.isDefault()).isTrue();
    assertThat(response.companyProfile()).isNotNull();
    assertThat(response.companyProfile().companyContext())
      .isEqualTo(companyContext);
    assertThat(response.companyProfile().contextHash()).hasSize(64);
    assertThat(response.companyProfile().keywords().risks())
      .extracting(PersonaResponse.SelectedOptionResponse::code)
      .containsExactly("FX_RAW_MATERIAL");

    String embeddingText = findPersonaEmbeddingText(
      UUID.fromString(response.id())
    );
    assertThat(embeddingText)
      .contains("기업 프로필")
      .contains("회사명 또는 페르소나 이름: 우리 회사 관점")
      .contains("환율/원자재 리스크")
      .contains(companyContext);
  }

  @Test
  void createsPersonPersonaWithSelectedOptionsAndRejectsDuplicateName() {
    UUID userId = insertUser();
    String suffix = UUID
      .randomUUID()
      .toString()
      .replace("-", "")
      .toUpperCase(java.util.Locale.ROOT);
    String roleCode = "ROLE_TEST_" + suffix;
    String industryCode = "INDUSTRY_TEST_" + suffix;
    String interestCode = "INTEREST_TEST_" + suffix;
    String assetCode = "ASSET_TEST_" + suffix;
    insertJobCategory(roleCode, "ROLE", "백엔드 개발");
    insertJobCategory(industryCode, "INDUSTRY", "물류 SaaS");
    insertTopic(interestCode, "INTEREST", "공급망");
    insertTopic(assetCode, "ASSET", "달러");

    PersonaRequest request = new PersonaRequest(
      "취준생 공급망 관점",
      "PERSON",
      "EASY",
      new PersonProfileRequest("20S", "JOB_SEEKER"),
      null,
      new JobCategoriesRequest(
        List.of(new SelectedOptionRequest(roleCode, "백엔드 개발")),
        List.of(new SelectedOptionRequest(industryCode, "물류 SaaS"))
      ),
      List.of(new SelectedOptionRequest(interestCode, "공급망")),
      List.of(new SelectedOptionRequest(assetCode, "달러"))
    );

    PersonaResponse response = personaService.createPersona(userId, request);

    assertThat(response.name()).isEqualTo("취준생 공급망 관점");
    assertThat(response.perspectiveType()).isEqualTo("PERSON");
    assertThat(response.explanationLevel()).isEqualTo("EASY");
    assertThat(response.personProfile().ageGroup()).isEqualTo("20S");
    assertThat(response.personProfile().careerStatus()).isEqualTo("JOB_SEEKER");
    assertThat(response.jobCategories().roles())
      .extracting(PersonaResponse.SelectedOptionResponse::code)
      .containsExactly(roleCode);
    assertThat(response.jobCategories().industries())
      .extracting(PersonaResponse.SelectedOptionResponse::code)
      .containsExactly(industryCode);
    assertThat(response.interestTopics())
      .extracting(PersonaResponse.SelectedOptionResponse::code)
      .containsExactly(interestCode);
    assertThat(response.assetTopics())
      .extracting(PersonaResponse.SelectedOptionResponse::code)
      .containsExactly(assetCode);

    String embeddingText = findPersonaEmbeddingText(
      UUID.fromString(response.id())
    );
    assertThat(embeddingText)
      .contains("취업준비생")
      .contains("백엔드 개발")
      .contains("물류 SaaS")
      .contains("공급망")
      .contains("달러");

    assertThatThrownBy(() -> personaService.createPersona(userId, request))
      .isInstanceOf(ResponseStatusException.class)
      .hasMessageContaining("이미 사용 중인 페르소나 표시 이름입니다.");
  }

  @Test
  void allowsSamePersonaNameForDifferentUsers() {
    UUID firstUserId = insertUser();
    UUID secondUserId = insertUser();
    PersonaRequest request = new PersonaRequest(
      "같은 프로필명",
      "PERSON",
      "GENERAL",
      new PersonProfileRequest(null, "EMPLOYED"),
      null,
      new JobCategoriesRequest(List.of(), List.of()),
      List.of(),
      List.of()
    );

    PersonaResponse firstResponse = personaService.createPersona(firstUserId, request);
    PersonaResponse secondResponse = personaService.createPersona(secondUserId, request);

    assertThat(firstResponse.name()).isEqualTo("같은 프로필명");
    assertThat(secondResponse.name()).isEqualTo("같은 프로필명");
    assertThat(secondResponse.id()).isNotEqualTo(firstResponse.id());
  }

  @Test
  void deletePersonaRemovesPersonaAndRelatedRows() {
    UUID userId = insertUser();
    String suffix = UUID
      .randomUUID()
      .toString()
      .replace("-", "")
      .toUpperCase(java.util.Locale.ROOT);
    String roleCode = "ROLE_DELETE_" + suffix;
    String industryCode = "INDUSTRY_DELETE_" + suffix;
    String interestCode = "INTEREST_DELETE_" + suffix;
    String assetCode = "ASSET_DELETE_" + suffix;
    insertJobCategory(roleCode, "ROLE", "삭제 테스트 역할");
    insertJobCategory(industryCode, "INDUSTRY", "삭제 테스트 산업");
    insertTopic(interestCode, "INTEREST", "삭제 테스트 관심사");
    insertTopic(assetCode, "ASSET", "삭제 테스트 자산");

    personaService.createPersona(
      userId,
      new PersonaRequest(
        "기본 페르소나",
        "PERSON",
        "GENERAL",
        new PersonProfileRequest(null, "EMPLOYED"),
        null,
        new JobCategoriesRequest(List.of(), List.of()),
        List.of(),
        List.of()
      )
    );
    PersonaRequest request = new PersonaRequest(
      "삭제 대상 페르소나",
      "PERSON",
      "EASY",
      new PersonProfileRequest("30S", "JOB_SEEKER"),
      null,
      new JobCategoriesRequest(
        List.of(new SelectedOptionRequest(roleCode, "삭제 테스트 역할")),
        List.of(new SelectedOptionRequest(industryCode, "삭제 테스트 산업"))
      ),
      List.of(new SelectedOptionRequest(interestCode, "삭제 테스트 관심사")),
      List.of(new SelectedOptionRequest(assetCode, "삭제 테스트 자산"))
    );
    PersonaResponse target = personaService.createPersona(userId, request);
    UUID personaId = UUID.fromString(target.id());

    assertThat(countPersonaRows(personaId)).isEqualTo(1);
    assertThat(countRowsByPersonaId("person_persona_profiles", personaId))
      .isEqualTo(1);
    assertThat(countRowsByPersonaId("persona_job_categories", personaId))
      .isEqualTo(2);
    assertThat(countRowsByPersonaId("persona_interest_topics", personaId))
      .isEqualTo(1);
    assertThat(countRowsByPersonaId("persona_asset_topics", personaId))
      .isEqualTo(1);
    assertThat(countRowsByPersonaId("persona_embeddings", personaId))
      .isEqualTo(1);

    personaService.deletePersona(userId, personaId);

    assertThat(countPersonaRows(personaId)).isZero();
    assertThat(countRowsByPersonaId("person_persona_profiles", personaId))
      .isZero();
    assertThat(countRowsByPersonaId("persona_job_categories", personaId))
      .isZero();
    assertThat(countRowsByPersonaId("persona_interest_topics", personaId))
      .isZero();
    assertThat(countRowsByPersonaId("persona_asset_topics", personaId))
      .isZero();
    assertThat(countRowsByPersonaId("persona_embeddings", personaId))
      .isZero();

    PersonaResponse recreated = personaService.createPersona(userId, request);
    assertThat(recreated.name()).isEqualTo("삭제 대상 페르소나");
    assertThat(recreated.id()).isNotEqualTo(target.id());
  }

  @Test
  void savesDefaultPersonOnboardingWithCustomPersonaName() {
    UUID userId = insertUser();
    String suffix = UUID
      .randomUUID()
      .toString()
      .replace("-", "")
      .toUpperCase(java.util.Locale.ROOT);
    String roleCode = "ROLE_SIGNUP_" + suffix;
    String interestCode = "INTEREST_SIGNUP_" + suffix;
    insertJobCategory(roleCode, "ROLE", "데이터 분석");
    insertTopic(interestCode, "INTEREST", "AI 산업");

    personaService.saveDefaultPersonOnboarding(
      userId,
      new SignupOnboardingRequest(
        new SignupOnboardingRequest.UserProfileRequest("EMPLOYED", "GENERAL"),
        new SignupOnboardingRequest.JobCategoriesRequest(
          List.of(new SignupOnboardingRequest.SelectedOptionRequest(roleCode, "데이터 분석")),
          List.of()
        ),
        List.of(new SignupOnboardingRequest.SelectedOptionRequest(interestCode, "AI 산업")),
        List.of(),
        "PERSON",
        "김싸피",
        null
      )
    );

    OnboardingResponse onboarding = personaService.getDefaultOnboarding(userId);
    assertThat(onboarding.perspectiveType()).isEqualTo("PERSON");
    assertThat(onboarding.name()).isEqualTo("김싸피");
    assertThat(onboarding.userProfile().careerStatus()).isEqualTo("EMPLOYED");

    PersonaResponse persona = personaService
      .getPersonas(userId)
      .stream()
      .filter(PersonaResponse::isDefault)
      .findFirst()
      .orElseThrow();
    assertThat(persona.name()).isEqualTo("김싸피");
    assertThat(persona.perspectiveType()).isEqualTo("PERSON");
  }

  @Test
  void savesDefaultCompanyOnboardingWithCompanyContext() {
    UUID userId = insertUser();
    String companyContext =
      "HL만도는 자동차 부품과 모빌리티 기술을 다루며 자율주행, 공급망, 보안 규제에 민감합니다.";

    personaService.saveDefaultCompanyOnboarding(
      userId,
      new SignupOnboardingRequest(
        null,
        null,
        List.of(),
        List.of(),
        "COMPANY",
        null,
        new SignupOnboardingRequest.CompanyProfileRequest(
          "HL만도",
          companyContext,
          new SignupOnboardingRequest.CompanyKeywordsRequest(
            List.of(new SignupOnboardingRequest.SelectedOptionRequest("MOBILITY", "모빌리티")),
            List.of(new SignupOnboardingRequest.SelectedOptionRequest("MANUFACTURING_SUPPLY", "제조/공급")),
            List.of(new SignupOnboardingRequest.SelectedOptionRequest("ENTERPRISE_CUSTOMER", "기업 고객")),
            List.of(new SignupOnboardingRequest.SelectedOptionRequest("REGULATORY_COMPLIANCE", "규제 준수")),
            List.of(new SignupOnboardingRequest.SelectedOptionRequest("SUPPLY_CHAIN", "공급망 리스크")),
            List.of(new SignupOnboardingRequest.SelectedOptionRequest("AI_AUTOMATION", "AI/자동화 활용"))
          )
        )
      )
    );

    OnboardingResponse onboarding = personaService.getDefaultOnboarding(userId);
    assertThat(onboarding.perspectiveType()).isEqualTo("COMPANY");
    assertThat(onboarding.name()).isEqualTo("HL만도");
    assertThat(onboarding.companyProfile()).isNotNull();
    assertThat(onboarding.companyProfile().companyContext())
      .isEqualTo(companyContext);

    PersonaResponse persona = personaService
      .getPersonas(userId)
      .stream()
      .filter(PersonaResponse::isDefault)
      .findFirst()
      .orElseThrow();
    assertThat(persona.perspectiveType()).isEqualTo("COMPANY");
    assertThat(persona.companyProfile().companyContext())
      .isEqualTo(companyContext);
    assertThat(persona.companyProfile().keywords().industries())
      .extracting(PersonaResponse.SelectedOptionResponse::code)
      .containsExactly("MOBILITY");

    String embeddingText = findPersonaEmbeddingText(
      UUID.fromString(persona.id())
    );
    assertThat(embeddingText)
      .contains("기업 프로필")
      .contains("회사명 또는 페르소나 이름: HL만도")
      .contains("공급망 리스크")
      .contains(companyContext);
  }

  private UUID insertUser() {
    return jdbcTemplate.queryForObject(
      """
        INSERT INTO users (
          status,
          user_role,
          created_at,
          updated_at
        )
        VALUES (
          'ACTIVE',
          'USER',
          NOW(),
          NOW()
        )
        RETURNING id
        """,
      Map.of(),
      UUID.class
    );
  }

  private void insertJobCategory(
    String code,
    String categoryType,
    String nameKo
  ) {
    jdbcTemplate.update(
      """
        INSERT INTO job_categories (
          code,
          category_type,
          name_ko,
          depth,
          sort_order,
          is_active
        )
        VALUES (
          :code,
          :categoryType,
          :nameKo,
          1,
          0,
          TRUE
        )
        """,
      new MapSqlParameterSource()
        .addValue("code", code)
        .addValue("categoryType", categoryType)
        .addValue("nameKo", nameKo)
    );
  }

  private void insertTopic(String code, String category, String nameKo) {
    jdbcTemplate.update(
      """
        INSERT INTO topics (
          code,
          category,
          name_ko,
          sort_order,
          is_active
        )
        VALUES (
          :code,
          :category,
          :nameKo,
          0,
          TRUE
        )
        """,
      new MapSqlParameterSource()
        .addValue("code", code)
        .addValue("category", category)
        .addValue("nameKo", nameKo)
    );
  }

  private String findPersonaEmbeddingText(UUID personaId) {
    return jdbcTemplate.queryForObject(
      """
        SELECT embedding_text
        FROM persona_embeddings
        WHERE persona_id = :personaId
        """,
      Map.of("personaId", personaId),
      String.class
    );
  }

  private long countPersonaRows(UUID personaId) {
    return jdbcTemplate.queryForObject(
      """
        SELECT COUNT(*)
        FROM user_personas
        WHERE id = :personaId
        """,
      Map.of("personaId", personaId),
      Long.class
    );
  }

  private long countRowsByPersonaId(String tableName, UUID personaId) {
    return jdbcTemplate.queryForObject(
      """
        SELECT COUNT(*)
        FROM %s
        WHERE persona_id = :personaId
        """.formatted(tableName),
      Map.of("personaId", personaId),
      Long.class
    );
  }
}
