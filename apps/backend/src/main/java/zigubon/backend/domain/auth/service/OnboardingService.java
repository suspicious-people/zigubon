package zigubon.backend.domain.auth.service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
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
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest.SelectedOptionRequest;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.JobCategoriesResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.UserProfileResponse;
import zigubon.backend.domain.auth.repository.UserOnboardingEmbeddingRepository;
import zigubon.backend.domain.auth.service.OnboardingProfileTextBuilder.BuiltProfileText;

@Slf4j
@Service
public class OnboardingService {

  private static final String USER_ID_PARAM = "userId";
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
  private static final int DEFAULT_BACKFILL_LIMIT = 100;
  private static final int MAX_BACKFILL_LIMIT = 500;

  private final NamedParameterJdbcTemplate jdbcTemplate;
  private final OnboardingProfileTextBuilder profileTextBuilder;
  private final AiGatewayService aiGatewayService;
  private final UserOnboardingEmbeddingRepository onboardingEmbeddingRepository;

  public OnboardingService(
    NamedParameterJdbcTemplate jdbcTemplate,
    OnboardingProfileTextBuilder profileTextBuilder,
    AiGatewayService aiGatewayService,
    UserOnboardingEmbeddingRepository onboardingEmbeddingRepository
  ) {
    this.jdbcTemplate = jdbcTemplate;
    this.profileTextBuilder = profileTextBuilder;
    this.aiGatewayService = aiGatewayService;
    this.onboardingEmbeddingRepository = onboardingEmbeddingRepository;
  }

  @Transactional
  public void saveSignupOnboarding(
    UUID userId,
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding == null || onboarding.userProfile() == null) {
      throw badRequest("온보딩 프로필 정보가 필요합니다.");
    }

    String careerStatus = requireCode(
      onboarding.userProfile().careerStatus(),
      "커리어 상태가 필요합니다."
    );
    if (!CAREER_STATUSES.contains(careerStatus)) {
      throw badRequest("지원하지 않는 커리어 상태입니다.");
    }

    String explanationLevel = requireCode(
      onboarding.userProfile().explanationLevel(),
      "설명 방식이 필요합니다."
    );
    if (!EXPLANATION_LEVELS.contains(explanationLevel)) {
      throw badRequest("지원하지 않는 설명 난이도입니다.");
    }

    List<SelectedOptionRequest> roles = roleSelections(onboarding);
    requireSelection(roles, "역할 선택이 필요합니다.");
    List<SelectedOptionRequest> interests = onboarding.interestTopics();
    requireSelection(interests, "관심 이슈 선택이 필요합니다.");

    upsertUserProfile(userId, careerStatus, explanationLevel);
    replaceUserJobCategories(
      userId,
      resolveJobCategoryIds(roles, "ROLE", "roles")
    );
    replaceUserJobCategories(
      userId,
      resolveJobCategoryIds(
        industrySelections(onboarding),
        "INDUSTRY",
        "industries"
      ),
      false
    );
    replaceUserTopics(
      "user_interest_topics",
      userId,
      resolveTopicIds(interests, "INTEREST", "interestTopics")
    );
    replaceUserTopics(
      "user_asset_topics",
      userId,
      resolveTopicIds(onboarding.assetTopics(), "ASSET", "assetTopics")
    );
    refreshOnboardingEmbedding(userId);
  }

  public OnboardingEmbeddingBackfillResult backfillOnboardingEmbeddings(
    Integer limit
  ) {
    int normalizedLimit = normalizeBackfillLimit(limit);
    List<UUID> userIds = onboardingEmbeddingRepository.findProfileUserIds(
      normalizedLimit
    );
    int createdOrUpdatedCount = 0;
    int skippedCount = 0;
    int failedCount = 0;

    log.info(
      "[onboarding-embedding-backfill] started targetCount={} limit={}",
      userIds.size(),
      normalizedLimit
    );

    for (UUID userId : userIds) {
      OnboardingEmbeddingRefreshStatus status = refreshOnboardingEmbedding(
        userId
      );
      if (status == OnboardingEmbeddingRefreshStatus.REFRESHED) {
        createdOrUpdatedCount++;
      } else if (status == OnboardingEmbeddingRefreshStatus.SKIPPED) {
        skippedCount++;
      } else {
        failedCount++;
      }
    }

    log.info(
      "[onboarding-embedding-backfill] completed targetCount={} refreshed={} skipped={} failed={}",
      userIds.size(),
      createdOrUpdatedCount,
      skippedCount,
      failedCount
    );

    return new OnboardingEmbeddingBackfillResult(
      userIds.size(),
      createdOrUpdatedCount,
      skippedCount,
      failedCount
    );
  }

  @Transactional(readOnly = true)
  public OnboardingResponse getUserOnboarding(UUID userId) {
    UserProfileResponse userProfile = findUserProfile(userId);

    return new OnboardingResponse(
      userProfile,
      new JobCategoriesResponse(
        findJobCategoryOptions(userId, "ROLE"),
        findJobCategoryOptions(userId, "INDUSTRY")
      ),
      findTopicOptions(userId, "user_interest_topics", "INTEREST"),
      findTopicOptions(userId, "user_asset_topics", "ASSET")
    );
  }

  private UserProfileResponse findUserProfile(UUID userId) {
    String sql = """
      SELECT career_status, explanation_level
      FROM user_profiles
      WHERE user_id = :userId
      """;

    List<UserProfileResponse> profiles = jdbcTemplate.query(
      sql,
      Map.of(USER_ID_PARAM, userId),
      (rs, rowNum) -> new UserProfileResponse(
        rs.getString("career_status"),
        rs.getString("explanation_level")
      )
    );

    if (profiles.isEmpty()) {
      throw new ResponseStatusException(
        HttpStatus.NOT_FOUND,
        "온보딩 정보를 찾을 수 없습니다."
      );
    }

    return profiles.get(0);
  }

  private List<SelectedOptionResponse> findJobCategoryOptions(
    UUID userId,
    String categoryType
  ) {
    String sql = """
      SELECT jc.code, jc.name_ko
      FROM user_job_categories ujc
      JOIN job_categories jc ON jc.id = ujc.job_category_id
      WHERE ujc.user_id = :userId
        AND jc.category_type = :categoryType
        AND jc.is_active = TRUE
      ORDER BY jc.sort_order, jc.name_ko
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue(USER_ID_PARAM, userId)
        .addValue("categoryType", categoryType),
      (rs, rowNum) -> new SelectedOptionResponse(
        rs.getString("code"),
        rs.getString("name_ko")
      )
    );
  }

  private List<SelectedOptionResponse> findTopicOptions(
    UUID userId,
    String tableName,
    String category
  ) {
    String sql = """
      SELECT t.code, t.name_ko
      FROM %s ut
      JOIN topics t ON t.id = ut.topic_id
      WHERE ut.user_id = :userId
        AND t.category = :category
        AND t.is_active = TRUE
      ORDER BY t.sort_order, t.name_ko
      """.formatted(tableName);

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue(USER_ID_PARAM, userId)
        .addValue("category", category),
      (rs, rowNum) -> new SelectedOptionResponse(
        rs.getString("code"),
        rs.getString("name_ko")
      )
    );
  }

  private void upsertUserProfile(
    UUID userId,
    String careerStatus,
    String explanationLevel
  ) {
    String sql = """
      INSERT INTO user_profiles (
        user_id,
        career_status,
        explanation_level,
        created_at,
        updated_at
      )
      VALUES (
        :userId,
        :careerStatus,
        :explanationLevel,
        NOW(),
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE
      SET
        career_status = EXCLUDED.career_status,
        explanation_level = EXCLUDED.explanation_level,
        updated_at = NOW()
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue(USER_ID_PARAM, userId)
        .addValue("careerStatus", careerStatus)
        .addValue("explanationLevel", explanationLevel)
    );
  }

  private void replaceUserJobCategories(UUID userId, List<Long> roleIds) {
    deleteUserJobCategories(userId);
    insertUserJobCategories(userId, roleIds);
  }

  private void replaceUserJobCategories(
    UUID userId,
    List<Long> categoryIds,
    boolean deleteExisting
  ) {
    if (deleteExisting) {
      deleteUserJobCategories(userId);
    }
    insertUserJobCategories(userId, categoryIds);
  }

  private void deleteUserJobCategories(UUID userId) {
    jdbcTemplate.update(
      "DELETE FROM user_job_categories WHERE user_id = :userId",
      Map.of(USER_ID_PARAM, userId)
    );
  }

  private void insertUserJobCategories(UUID userId, List<Long> categoryIds) {
    for (Long categoryId : categoryIds) {
      jdbcTemplate.update(
        """
          INSERT INTO user_job_categories (
            user_id,
            job_category_id,
            created_at
          )
          VALUES (
            :userId,
            :categoryId,
            NOW()
          )
          ON CONFLICT (user_id, job_category_id) DO NOTHING
          """,
        new MapSqlParameterSource()
          .addValue(USER_ID_PARAM, userId)
          .addValue("categoryId", categoryId)
      );
    }
  }

  private void replaceUserTopics(
    String tableName,
    UUID userId,
    List<Long> topicIds
  ) {
    jdbcTemplate.update(
      "DELETE FROM " + tableName + " WHERE user_id = :userId",
      Map.of(USER_ID_PARAM, userId)
    );

    for (Long topicId : topicIds) {
      jdbcTemplate.update(
        """
          INSERT INTO %s (
            user_id,
            topic_id,
            created_at
          )
          VALUES (
            :userId,
            :topicId,
            NOW()
          )
          ON CONFLICT (user_id, topic_id) DO NOTHING
          """.formatted(tableName),
        new MapSqlParameterSource()
          .addValue(USER_ID_PARAM, userId)
          .addValue("topicId", topicId)
      );
    }
  }

  private OnboardingEmbeddingRefreshStatus refreshOnboardingEmbedding(UUID userId) {
    try {
      OnboardingResponse savedOnboarding = getUserOnboarding(userId);
      BuiltProfileText profileText = profileTextBuilder.build(savedOnboarding);

      boolean unchanged = onboardingEmbeddingRepository
        .findEmbeddingHash(userId)
        .filter(profileText.embeddingHash()::equals)
        .isPresent();
      if (unchanged) {
        log.info(
          "[onboarding-embedding] skipped userId={} reason=hash_unchanged",
          userId
        );
        return OnboardingEmbeddingRefreshStatus.SKIPPED;
      }

      AiTextEmbeddingResponse embeddingResponse =
        aiGatewayService.createTextEmbedding(
          new AiTextEmbeddingRequest(
            profileText.embeddingText(),
            AiTextEmbeddingRequest.DEFAULT_EMBEDDING_MODEL,
            AiTextEmbeddingRequest.DEFAULT_EMBEDDING_VERSION
          ),
          "onboarding-embedding-" + userId,
          "onboarding-embedding-" + userId,
          userId.toString()
        );

      onboardingEmbeddingRepository.upsert(
        userId,
        embeddingResponse.embedding(),
        profileText.embeddingText(),
        profileText.embeddingHash(),
        AiTextEmbeddingRequest.DEFAULT_EMBEDDING_VERSION,
        normalizeOrDefault(
          embeddingResponse.model(),
          AiTextEmbeddingRequest.DEFAULT_EMBEDDING_MODEL
        )
      );
      log.info("[onboarding-embedding] refreshed userId={}", userId);
      return OnboardingEmbeddingRefreshStatus.REFRESHED;
    } catch (RuntimeException exception) {
      log.warn(
        "[onboarding-embedding] refresh_failed userId={} error={}",
        userId,
        exception.getMessage(),
        exception
      );
      return OnboardingEmbeddingRefreshStatus.FAILED;
    }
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

  private List<Long> resolveJobCategoryIds(
    List<SelectedOptionRequest> selections,
    String categoryType,
    String fieldName
  ) {
    List<String> codes = selectedCodes(selections);
    if (codes.isEmpty()) {
      return List.of();
    }

    String sql = """
      SELECT id, code
      FROM job_categories
      WHERE code IN (:codes)
        AND category_type = :categoryType
        AND is_active = TRUE
      """;

    return resolveIds(
      sql,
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

    String sql = """
      SELECT id, code
      FROM topics
      WHERE code IN (:codes)
        AND category = :category
        AND is_active = TRUE
      """;

    return resolveIds(
      sql,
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
      .collect(
        java.util.stream.Collectors.toMap(
          Map.Entry::getKey,
          Map.Entry::getValue
        )
      );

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

  private List<SelectedOptionRequest> roleSelections(
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding.jobCategories() == null) {
      return List.of();
    }
    return onboarding.jobCategories().roles();
  }

  private List<SelectedOptionRequest> industrySelections(
    SignupOnboardingRequest onboarding
  ) {
    if (onboarding.jobCategories() == null) {
      return List.of();
    }
    return onboarding.jobCategories().industries();
  }

  private String normalizeCode(String value) {
    if (value == null) {
      return null;
    }
    String normalized = value.trim();
    return normalized.isBlank()
      ? null
      : normalized.toUpperCase(Locale.ROOT);
  }

  private String normalizeOrDefault(String value, String defaultValue) {
    if (value == null || value.isBlank()) {
      return defaultValue;
    }
    return value.trim();
  }

  private String requireCode(String value, String message) {
    String normalized = normalizeCode(value);
    if (normalized == null) {
      throw badRequest(message);
    }
    return normalized;
  }

  private void requireSelection(
    List<SelectedOptionRequest> selections,
    String message
  ) {
    if (selectedCodes(selections).isEmpty()) {
      throw badRequest(message);
    }
  }

  private ResponseStatusException badRequest(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  private enum OnboardingEmbeddingRefreshStatus {
    REFRESHED,
    SKIPPED,
    FAILED,
  }

  public record OnboardingEmbeddingBackfillResult(
    int targetCount,
    int createdOrUpdatedCount,
    int skippedCount,
    int failedCount
  ) {}
}
