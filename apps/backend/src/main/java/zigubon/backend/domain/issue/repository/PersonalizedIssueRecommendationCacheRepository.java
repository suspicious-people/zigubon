package zigubon.backend.domain.issue.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueRecommendationRepository.RecommendedIssueRow;

@Repository
public class PersonalizedIssueRecommendationCacheRepository {

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public PersonalizedIssueRecommendationCacheRepository(
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Optional<List<RecommendedIssueRow>> findCachedRows(
    UUID personaId,
    String personaSnapshotHash,
    long latestPipelineRunId,
    String algorithmVersion,
    String issueSummaryPromptVersion,
    int limit
  ) {
    String sql = """
      SELECT
        items.issue_id,
        items.issue_pipeline_run_id,
        items.issue_pipeline_run_at,
        items.issue_title,
        items.issue_summary,
        items.country_code,
        items.country_name,
        items.category,
        items.perspective_type,
        items.personal_labels,
        items.company_labels,
        items.personal_match_label,
        items.personal_match_group,
        items.company_match_label,
        items.company_match_group,
        items.hot_score,
        items.similarity,
        items.recommendation_score
      FROM persona_issue_recommendation_runs runs
      JOIN persona_issue_recommendation_items items
        ON items.recommendation_run_id = runs.id
      WHERE runs.persona_id = :personaId
        AND runs.persona_snapshot_hash = :personaSnapshotHash
        AND runs.latest_pipeline_run_id = :latestPipelineRunId
        AND runs.algorithm_version = :algorithmVersion
        AND runs.issue_summary_prompt_version = :issueSummaryPromptVersion
        AND runs.limit_count = :limit
      ORDER BY items.rank_order
      """;

    List<RecommendedIssueRow> rows = jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue("personaId", personaId)
        .addValue("personaSnapshotHash", personaSnapshotHash)
        .addValue("latestPipelineRunId", latestPipelineRunId)
        .addValue("algorithmVersion", algorithmVersion)
        .addValue("issueSummaryPromptVersion", issueSummaryPromptVersion)
        .addValue("limit", limit),
      this::mapCachedRow
    );

    return rows.isEmpty() ? Optional.empty() : Optional.of(rows);
  }

  public void upsertRecommendationRun(
    UUID userId,
    UUID personaId,
    String personaSnapshotHash,
    long latestPipelineRunId,
    String algorithmVersion,
    String issueSummaryPromptVersion,
    int limit,
    OffsetDateTime generatedAt,
    List<RecommendedIssueRow> rows
  ) {
    if (rows == null || rows.isEmpty()) {
      return;
    }

    UUID runId = upsertRun(
      userId,
      personaId,
      personaSnapshotHash,
      latestPipelineRunId,
      algorithmVersion,
      issueSummaryPromptVersion,
      limit,
      generatedAt
    );
    replaceItems(runId, rows);
  }

  private UUID upsertRun(
    UUID userId,
    UUID personaId,
    String personaSnapshotHash,
    long latestPipelineRunId,
    String algorithmVersion,
    String issueSummaryPromptVersion,
    int limit,
    OffsetDateTime generatedAt
  ) {
    String sql = """
      INSERT INTO persona_issue_recommendation_runs (
        user_id,
        persona_id,
        persona_snapshot_hash,
        latest_pipeline_run_id,
        algorithm_version,
        issue_summary_prompt_version,
        limit_count,
        generated_at,
        created_at,
        updated_at
      )
      VALUES (
        :userId,
        :personaId,
        :personaSnapshotHash,
        :latestPipelineRunId,
        :algorithmVersion,
        :issueSummaryPromptVersion,
        :limit,
        :generatedAt,
        NOW(),
        NOW()
      )
      ON CONFLICT (
        persona_id,
        persona_snapshot_hash,
        latest_pipeline_run_id,
        algorithm_version,
        issue_summary_prompt_version,
        limit_count
      ) DO UPDATE
      SET
        generated_at = EXCLUDED.generated_at,
        updated_at = NOW()
      RETURNING id
      """;

    return jdbcTemplate.queryForObject(
      sql,
      new MapSqlParameterSource()
        .addValue("userId", userId)
        .addValue("personaId", personaId)
        .addValue("personaSnapshotHash", personaSnapshotHash)
        .addValue("latestPipelineRunId", latestPipelineRunId)
        .addValue("algorithmVersion", algorithmVersion)
        .addValue("issueSummaryPromptVersion", issueSummaryPromptVersion)
        .addValue("limit", limit)
        .addValue("generatedAt", generatedAt),
      UUID.class
    );
  }

  private void replaceItems(UUID runId, List<RecommendedIssueRow> rows) {
    jdbcTemplate.update(
      "DELETE FROM persona_issue_recommendation_items WHERE recommendation_run_id = :runId",
      Map.of("runId", runId)
    );

    String sql = """
      INSERT INTO persona_issue_recommendation_items (
        recommendation_run_id,
        issue_id,
        issue_pipeline_run_id,
        issue_pipeline_run_at,
        rank_order,
        issue_title,
        issue_summary,
        country_code,
        country_name,
        category,
        perspective_type,
        personal_labels,
        company_labels,
        personal_match_label,
        personal_match_group,
        company_match_label,
        company_match_group,
        hot_score,
        similarity,
        recommendation_score,
        created_at,
        updated_at
      )
      VALUES (
        :runId,
        :issueId,
        :issuePipelineRunId,
        :issuePipelineRunAt,
        :rankOrder,
        :issueTitle,
        :issueSummary,
        :countryCode,
        :countryName,
        :category,
        :perspectiveType,
        :personalLabels,
        :companyLabels,
        :personalMatchLabel,
        :personalMatchGroup,
        :companyMatchLabel,
        :companyMatchGroup,
        :hotScore,
        :similarity,
        :recommendationScore,
        NOW(),
        NOW()
      )
      """;

    SqlParameterSource[] parameters = new SqlParameterSource[rows.size()];
    for (int index = 0; index < rows.size(); index++) {
      RecommendedIssueRow row = rows.get(index);
      parameters[index] = new MapSqlParameterSource()
        .addValue("runId", runId)
        .addValue("issueId", row.issueId())
        .addValue("issuePipelineRunId", row.pipelineRunId())
        .addValue("issuePipelineRunAt", row.pipelineRunAt())
        .addValue("rankOrder", index + 1)
        .addValue("issueTitle", row.issueTitle())
        .addValue("issueSummary", row.issueSummary())
        .addValue("countryCode", row.countryCode())
        .addValue("countryName", row.countryName())
        .addValue("category", row.category())
        .addValue("perspectiveType", row.perspectiveType())
        .addValue("personalLabels", row.personalLabels())
        .addValue("companyLabels", row.companyLabels())
        .addValue("personalMatchLabel", row.personalMatchLabel())
        .addValue("personalMatchGroup", row.personalMatchGroup())
        .addValue("companyMatchLabel", row.companyMatchLabel())
        .addValue("companyMatchGroup", row.companyMatchGroup())
        .addValue("hotScore", row.hotScore())
        .addValue("similarity", row.similarity())
        .addValue("recommendationScore", row.recommendationScore());
    }
    jdbcTemplate.batchUpdate(sql, parameters);
  }

  private RecommendedIssueRow mapCachedRow(
    ResultSet rs,
    int rowNum
  ) throws SQLException {
    return new RecommendedIssueRow(
      rs.getObject("issue_id", UUID.class),
      rs.getLong("issue_pipeline_run_id"),
      rs.getObject("issue_pipeline_run_at", OffsetDateTime.class),
      rs.getString("issue_title"),
      rs.getString("issue_summary"),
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
}
