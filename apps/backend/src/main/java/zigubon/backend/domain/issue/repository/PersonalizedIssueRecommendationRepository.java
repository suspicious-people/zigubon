package zigubon.backend.domain.issue.repository;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class PersonalizedIssueRecommendationRepository {

  private static final String ISSUE_TITLE_PLACEHOLDER = "이슈 분석 중";
  private static final int DISPLAY_ROOT_LIMIT_PER_COUNTRY = 10;

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public PersonalizedIssueRecommendationRepository(
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public List<RecommendedIssueRow> findPersonalizedRootIssues(
    UUID userId,
    UUID personaId,
    int limit,
    String promptVersion,
    OffsetDateTime asOf,
    BigDecimal minimumSimilarity
  ) {
    String sql = """
      WITH recent_runs AS (
        SELECT id, run_at
        FROM pipeline_runs
        WHERE status = 'COMPLETED'
          AND run_at <= CAST(:asOf AS TIMESTAMPTZ)
          AND run_at >= CAST(:asOf AS TIMESTAMPTZ) - INTERVAL '24 hours'
      ),
      recent_display_roots AS (
        SELECT
          issues.id,
          issues.pipeline_run_id,
          recent_runs.run_at,
          issues.title_ko,
          issues.hot_score,
          issues.embedding,
          countries.iso3 AS country_code,
          COALESCE(countries.name_ko, countries.name_en, countries.iso3) AS country_name,
          ROW_NUMBER() OVER (
            PARTITION BY issues.pipeline_run_id, issues.representative_country_id
            ORDER BY issues.hot_score DESC
          ) AS country_rank
        FROM recent_runs
        JOIN issues ON issues.pipeline_run_id = recent_runs.id
        JOIN countries
          ON countries.id = issues.representative_country_id
         AND countries.is_active = TRUE
        WHERE issues.issue_type = 'ROOT'
          AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
          AND BTRIM(issues.title_ko) <> :placeholderTitle
      ),
      fallback_run AS (
        SELECT pipeline_runs.id, pipeline_runs.run_at
        FROM pipeline_runs
        WHERE pipeline_runs.status = 'COMPLETED'
          AND EXISTS (
            SELECT 1
            FROM issues
            JOIN countries
              ON countries.id = issues.representative_country_id
             AND countries.is_active = TRUE
            WHERE issues.pipeline_run_id = pipeline_runs.id
              AND issues.issue_type = 'ROOT'
              AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
              AND BTRIM(issues.title_ko) <> :placeholderTitle
          )
        ORDER BY pipeline_runs.run_at DESC
        LIMIT 1
      ),
      fallback_display_roots AS (
        SELECT
          issues.id,
          issues.pipeline_run_id,
          fallback_run.run_at,
          issues.title_ko,
          issues.hot_score,
          issues.embedding,
          countries.iso3 AS country_code,
          COALESCE(countries.name_ko, countries.name_en, countries.iso3) AS country_name,
          ROW_NUMBER() OVER (
            PARTITION BY issues.pipeline_run_id, issues.representative_country_id
            ORDER BY issues.hot_score DESC
          ) AS country_rank
        FROM fallback_run
        JOIN issues ON issues.pipeline_run_id = fallback_run.id
        JOIN countries
          ON countries.id = issues.representative_country_id
         AND countries.is_active = TRUE
        WHERE issues.issue_type = 'ROOT'
          AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
          AND BTRIM(issues.title_ko) <> :placeholderTitle
      ),
      display_roots AS (
        SELECT *
        FROM recent_display_roots
        UNION ALL
        SELECT *
        FROM fallback_display_roots
        WHERE NOT EXISTS (SELECT 1 FROM recent_display_roots)
      ),
      display_roots_with_embedding_state AS (
        SELECT
          display_roots.*,
          COUNT(display_roots.embedding) OVER () AS embedding_root_count
        FROM display_roots
      ),
      persona_core AS (
        SELECT id, perspective_type
        FROM user_personas
        WHERE id = :personaId
          AND user_id = :userId
          AND is_active = TRUE
      ),
      personal_labels AS (
        SELECT pjc.persona_id, jc.name_ko AS label, jc.category_type AS match_group, 1 AS priority
        FROM persona_job_categories pjc
        JOIN job_categories jc ON jc.id = pjc.job_category_id
        WHERE pjc.persona_id = :personaId
          AND jc.is_active = TRUE
        UNION ALL
        SELECT pit.persona_id, topics.name_ko AS label, topics.category AS match_group, 2 AS priority
        FROM persona_interest_topics pit
        JOIN topics ON topics.id = pit.topic_id
        WHERE pit.persona_id = :personaId
          AND topics.category = 'INTEREST'
          AND topics.is_active = TRUE
        UNION ALL
        SELECT pat.persona_id, topics.name_ko AS label, topics.category AS match_group, 3 AS priority
        FROM persona_asset_topics pat
        JOIN topics ON topics.id = pat.topic_id
        WHERE pat.persona_id = :personaId
          AND topics.category = 'ASSET'
          AND topics.is_active = TRUE
      ),
      company_labels AS (
        SELECT
          pck.persona_id,
          ck.name_ko AS label,
          ck.category AS match_group,
          CASE ck.category
            WHEN 'SENSITIVE_ISSUE' THEN 1
            WHEN 'RISK' THEN 2
            WHEN 'OPPORTUNITY' THEN 3
            WHEN 'INDUSTRY' THEN 4
            WHEN 'BUSINESS_MODEL' THEN 5
            ELSE 6
          END AS priority
        FROM persona_company_keywords pck
        JOIN company_keywords ck ON ck.id = pck.company_keyword_id
        WHERE pck.persona_id = :personaId
          AND ck.is_active = TRUE
      ),
      persona_interest_labels AS (
        SELECT
          CAST(:personaId AS UUID) AS persona_id,
          COALESCE((
            SELECT STRING_AGG(DISTINCT label, ', ' ORDER BY label)
            FROM personal_labels
          ), '') AS personal_labels,
          COALESCE((
            SELECT STRING_AGG(DISTINCT label, ', ' ORDER BY label)
            FROM company_labels
          ), '') AS company_labels
      ),
      scored_roots AS (
        SELECT
          display_roots.id,
          display_roots.pipeline_run_id,
          display_roots.run_at,
          display_roots.title_ko,
          COALESCE(issue_summaries.summary_ko, '') AS summary_ko,
          display_roots.country_code,
          display_roots.country_name,
          COALESCE(issue_category.category, '일반') AS category,
          persona_core.perspective_type,
          COALESCE(persona_interest_labels.personal_labels, '') AS personal_labels,
          COALESCE(persona_interest_labels.company_labels, '') AS company_labels,
          personal_match.label AS personal_match_label,
          personal_match.match_group AS personal_match_group,
          company_match.label AS company_match_label,
          company_match.match_group AS company_match_group,
          COALESCE(personal_match_count.match_count, 0) AS personal_match_count,
          COALESCE(company_match_count.match_count, 0) AS company_match_count,
          COALESCE(company_priority_match_count.match_count, 0) AS company_priority_match_count,
          display_roots.hot_score,
          CAST(1 - (display_roots.embedding <=> persona_embeddings.embedding) AS NUMERIC) AS similarity
        FROM display_roots_with_embedding_state display_roots
        JOIN persona_embeddings
          ON persona_embeddings.persona_id = :personaId
        JOIN persona_core
          ON persona_core.id = persona_embeddings.persona_id
        LEFT JOIN persona_interest_labels
          ON persona_interest_labels.persona_id = persona_embeddings.persona_id
        LEFT JOIN issue_summaries
          ON issue_summaries.issue_id = display_roots.id
         AND issue_summaries.status = 'READY'
         AND issue_summaries.prompt_version = :promptVersion
        LEFT JOIN LATERAL (
          SELECT COALESCE(topics.name_ko, topics.name_en) AS category
          FROM issue_topics
          JOIN topics ON topics.id = issue_topics.topic_id
          WHERE issue_topics.issue_id = display_roots.id
          ORDER BY issue_topics.score DESC, topics.sort_order, topics.name_ko
          LIMIT 1
        ) issue_category ON TRUE
        LEFT JOIN LATERAL (
          SELECT label, match_group
          FROM personal_labels
          WHERE LOWER(CONCAT_WS(' ', display_roots.title_ko, issue_summaries.summary_ko, issue_category.category))
            LIKE '%' || LOWER(label) || '%'
          ORDER BY priority, label
          LIMIT 1
        ) personal_match ON TRUE
        LEFT JOIN LATERAL (
          SELECT COUNT(*) AS match_count
          FROM personal_labels
          WHERE LOWER(CONCAT_WS(' ', display_roots.title_ko, issue_summaries.summary_ko, issue_category.category))
            LIKE '%' || LOWER(label) || '%'
        ) personal_match_count ON TRUE
        LEFT JOIN LATERAL (
          SELECT label, match_group
          FROM company_labels
          WHERE LOWER(CONCAT_WS(' ', display_roots.title_ko, issue_summaries.summary_ko, issue_category.category))
            LIKE '%' || LOWER(label) || '%'
          ORDER BY priority, label
          LIMIT 1
        ) company_match ON TRUE
        LEFT JOIN LATERAL (
          SELECT COUNT(*) AS match_count
          FROM company_labels
          WHERE LOWER(CONCAT_WS(' ', display_roots.title_ko, issue_summaries.summary_ko, issue_category.category))
            LIKE '%' || LOWER(label) || '%'
        ) company_match_count ON TRUE
        LEFT JOIN LATERAL (
          SELECT COUNT(*) AS match_count
          FROM company_labels
          WHERE match_group IN ('SENSITIVE_ISSUE', 'RISK', 'OPPORTUNITY')
            AND LOWER(CONCAT_WS(' ', display_roots.title_ko, issue_summaries.summary_ko, issue_category.category))
              LIKE '%' || LOWER(label) || '%'
        ) company_priority_match_count ON TRUE
        WHERE display_roots.country_rank <= :displayRootLimitPerCountry
          AND (
            (
              display_roots.embedding_root_count > 0
              AND display_roots.embedding IS NOT NULL
              AND CAST(1 - (display_roots.embedding <=> persona_embeddings.embedding) AS NUMERIC) >= :minimumSimilarity
            )
            OR display_roots.embedding_root_count = 0
          )
      )
      SELECT
        scored_roots.*,
        CASE
          WHEN scored_roots.perspective_type = 'COMPANY' THEN
            COALESCE(scored_roots.similarity, 0) * 55
            + LEAST(scored_roots.company_match_count, 3) * 6
            + LEAST(scored_roots.company_priority_match_count, 2) * 8
            + LEAST(COALESCE(scored_roots.hot_score, 0), 100) * 0.05
          ELSE
            COALESCE(scored_roots.similarity, 0) * 65
            + LEAST(scored_roots.personal_match_count, 3) * 8
            + LEAST(COALESCE(scored_roots.hot_score, 0), 100) * 0.10
        END AS recommendation_score
      FROM scored_roots
      ORDER BY
        recommendation_score DESC,
        similarity DESC,
        hot_score DESC,
        run_at DESC
      LIMIT :limit
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue("userId", userId)
        .addValue("personaId", personaId)
        .addValue("limit", limit)
        .addValue("promptVersion", promptVersion)
        .addValue("placeholderTitle", ISSUE_TITLE_PLACEHOLDER)
        .addValue("asOf", asOf)
        .addValue("minimumSimilarity", minimumSimilarity)
        .addValue(
          "displayRootLimitPerCountry",
          DISPLAY_ROOT_LIMIT_PER_COUNTRY
        ),
      this::mapRecommendedIssue
    );
  }

  public Optional<Long> findLatestRecommendationPipelineRunId(
    OffsetDateTime asOf
  ) {
    String sql = """
      SELECT pipeline_runs.id
      FROM pipeline_runs
      WHERE pipeline_runs.status = 'COMPLETED'
        AND pipeline_runs.run_at <= CAST(:asOf AS TIMESTAMPTZ)
        AND EXISTS (
          SELECT 1
          FROM issues
          JOIN countries
            ON countries.id = issues.representative_country_id
           AND countries.is_active = TRUE
          WHERE issues.pipeline_run_id = pipeline_runs.id
            AND issues.issue_type = 'ROOT'
            AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
            AND BTRIM(issues.title_ko) <> :placeholderTitle
        )
      ORDER BY pipeline_runs.run_at DESC
      LIMIT 1
      """;

    return jdbcTemplate
      .query(
        sql,
        new MapSqlParameterSource()
          .addValue("asOf", asOf)
          .addValue("placeholderTitle", ISSUE_TITLE_PLACEHOLDER),
        (rs, rowNum) -> rs.getLong("id")
      )
      .stream()
      .findFirst();
  }

  private RecommendedIssueRow mapRecommendedIssue(
    java.sql.ResultSet rs,
    int rowNum
  ) throws java.sql.SQLException {
    return new RecommendedIssueRow(
      rs.getObject("id", UUID.class),
      rs.getLong("pipeline_run_id"),
      rs.getObject("run_at", OffsetDateTime.class),
      rs.getString("title_ko"),
      rs.getString("summary_ko"),
      rs.getString("country_code"),
      rs.getString("country_name"),
      rs.getString("category"),
      rs.getString("perspective_type"),
      rs.getString("personal_labels"),
      rs.getString("company_labels"),
      rs.getString("personal_match_label"),
      rs.getString("personal_match_group"),
      rs.getString("company_match_label"),
      rs.getString("company_match_group"),
      rs.getBigDecimal("hot_score"),
      rs.getBigDecimal("similarity"),
      rs.getBigDecimal("recommendation_score")
    );
  }

  public RecommendationDiagnostics findRecommendationDiagnostics(
    UUID userId,
    UUID personaId,
    OffsetDateTime asOf
  ) {
    String sql = """
      WITH recent_runs AS (
        SELECT id
        FROM pipeline_runs
        WHERE status = 'COMPLETED'
          AND run_at <= CAST(:asOf AS TIMESTAMPTZ)
          AND run_at >= CAST(:asOf AS TIMESTAMPTZ) - INTERVAL '24 hours'
      ),
      fallback_run AS (
        SELECT pipeline_runs.id
        FROM pipeline_runs
        WHERE pipeline_runs.status = 'COMPLETED'
          AND EXISTS (
            SELECT 1
            FROM issues
            JOIN countries
              ON countries.id = issues.representative_country_id
             AND countries.is_active = TRUE
            WHERE issues.pipeline_run_id = pipeline_runs.id
              AND issues.issue_type = 'ROOT'
              AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
              AND BTRIM(issues.title_ko) <> :placeholderTitle
          )
        ORDER BY pipeline_runs.run_at DESC
        LIMIT 1
      ),
      persona_embedding AS (
        SELECT embedding
        FROM persona_embeddings
        JOIN user_personas
          ON user_personas.id = persona_embeddings.persona_id
         AND user_personas.user_id = :userId
         AND user_personas.is_active = TRUE
        WHERE persona_embeddings.persona_id = :personaId
        LIMIT 1
      )
      SELECT
        EXISTS (
          SELECT 1
          FROM persona_embedding
          WHERE embedding IS NOT NULL
        ) AS persona_embedding_present,
        (
          SELECT vector_dims(embedding)
          FROM persona_embedding
          WHERE embedding IS NOT NULL
        ) AS persona_embedding_dimension,
        (SELECT COUNT(*) FROM recent_runs) AS recent_run_count,
        (
          SELECT COUNT(*)
          FROM recent_runs
          JOIN issues ON issues.pipeline_run_id = recent_runs.id
          JOIN countries
            ON countries.id = issues.representative_country_id
           AND countries.is_active = TRUE
          WHERE issues.issue_type = 'ROOT'
            AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
            AND BTRIM(issues.title_ko) <> :placeholderTitle
        ) AS recent_root_count,
        (
          SELECT COUNT(*)
          FROM recent_runs
          JOIN issues ON issues.pipeline_run_id = recent_runs.id
          JOIN countries
            ON countries.id = issues.representative_country_id
           AND countries.is_active = TRUE
          WHERE issues.issue_type = 'ROOT'
            AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
            AND BTRIM(issues.title_ko) <> :placeholderTitle
            AND issues.embedding IS NOT NULL
        ) AS recent_root_embedding_count,
        (
          SELECT COUNT(*)
          FROM fallback_run
          JOIN issues ON issues.pipeline_run_id = fallback_run.id
          JOIN countries
            ON countries.id = issues.representative_country_id
           AND countries.is_active = TRUE
          WHERE issues.issue_type = 'ROOT'
            AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
            AND BTRIM(issues.title_ko) <> :placeholderTitle
        ) AS fallback_root_count,
        (
          SELECT COUNT(*)
          FROM fallback_run
          JOIN issues ON issues.pipeline_run_id = fallback_run.id
          JOIN countries
            ON countries.id = issues.representative_country_id
           AND countries.is_active = TRUE
          WHERE issues.issue_type = 'ROOT'
            AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
            AND BTRIM(issues.title_ko) <> :placeholderTitle
            AND issues.embedding IS NOT NULL
        ) AS fallback_root_embedding_count
      """;

    return jdbcTemplate.queryForObject(
      sql,
      new MapSqlParameterSource()
        .addValue("userId", userId)
        .addValue("personaId", personaId)
        .addValue("asOf", asOf)
        .addValue("placeholderTitle", ISSUE_TITLE_PLACEHOLDER),
      (rs, rowNum) -> new RecommendationDiagnostics(
        rs.getBoolean("persona_embedding_present"),
        (Integer) rs.getObject("persona_embedding_dimension"),
        rs.getLong("recent_run_count"),
        rs.getLong("recent_root_count"),
        rs.getLong("recent_root_embedding_count"),
        rs.getLong("fallback_root_count"),
        rs.getLong("fallback_root_embedding_count")
      )
    );
  }

  public record RecommendedIssueRow(
    UUID issueId,
    Long pipelineRunId,
    OffsetDateTime pipelineRunAt,
    String issueTitle,
    String issueSummary,
    String countryCode,
    String countryName,
    String category,
    String perspectiveType,
    String personalLabels,
    String companyLabels,
    String personalMatchLabel,
    String personalMatchGroup,
    String companyMatchLabel,
    String companyMatchGroup,
    BigDecimal hotScore,
    BigDecimal similarity,
    BigDecimal recommendationScore
  ) {}

  public record RecommendationDiagnostics(
    boolean personaEmbeddingPresent,
    Integer personaEmbeddingDimension,
    long recentRunCount,
    long recentRootCount,
    long recentRootEmbeddingCount,
    long fallbackRootCount,
    long fallbackRootEmbeddingCount
  ) {}
}
