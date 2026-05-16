package zigubon.backend.domain.issue.repository;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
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
      persona_interest_labels AS (
        SELECT
          persona_interest_topics.persona_id,
          STRING_AGG(topics.name_ko, ', ' ORDER BY topics.sort_order, topics.name_ko) AS labels
        FROM persona_interest_topics
        JOIN topics ON topics.id = persona_interest_topics.topic_id
        WHERE persona_interest_topics.persona_id = :personaId
          AND topics.category = 'INTEREST'
          AND topics.is_active = TRUE
        GROUP BY persona_interest_topics.persona_id
      )
      SELECT
        display_roots.id,
        display_roots.pipeline_run_id,
        display_roots.title_ko,
        COALESCE(issue_summaries.summary_ko, '') AS summary_ko,
        display_roots.country_code,
        display_roots.country_name,
        COALESCE(issue_category.category, '일반') AS category,
        COALESCE(persona_interest_labels.labels, '') AS interest_labels,
        display_roots.hot_score,
        CAST(1 - (display_roots.embedding <=> persona_embeddings.embedding) AS NUMERIC) AS similarity
      FROM display_roots
      JOIN persona_embeddings
        ON persona_embeddings.persona_id = :personaId
      JOIN user_personas
        ON user_personas.id = persona_embeddings.persona_id
       AND user_personas.user_id = :userId
       AND user_personas.is_active = TRUE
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
      WHERE display_roots.country_rank <= :displayRootLimitPerCountry
        AND display_roots.embedding IS NOT NULL
        AND CAST(1 - (display_roots.embedding <=> persona_embeddings.embedding) AS NUMERIC) >= :minimumSimilarity
      ORDER BY
        display_roots.embedding <=> persona_embeddings.embedding,
        display_roots.hot_score DESC,
        display_roots.run_at DESC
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

  private RecommendedIssueRow mapRecommendedIssue(
    java.sql.ResultSet rs,
    int rowNum
  ) throws java.sql.SQLException {
    return new RecommendedIssueRow(
      rs.getObject("id", UUID.class),
      rs.getLong("pipeline_run_id"),
      rs.getString("title_ko"),
      rs.getString("summary_ko"),
      rs.getString("country_code"),
      rs.getString("country_name"),
      rs.getString("category"),
      rs.getString("interest_labels"),
      rs.getBigDecimal("hot_score"),
      rs.getBigDecimal("similarity")
    );
  }

  public record RecommendedIssueRow(
    UUID issueId,
    Long pipelineRunId,
    String issueTitle,
    String issueSummary,
    String countryCode,
    String countryName,
    String category,
    String interestLabels,
    BigDecimal hotScore,
    BigDecimal similarity
  ) {}
}
