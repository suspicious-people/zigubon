package zigubon.backend.domain.issue.repository;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class PersonalizedIssueSummaryRepository {

  private static final String PARAM_ISSUE_ID = "issueId";

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public PersonalizedIssueSummaryRepository(
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Optional<String> findContent(
    UUID issueId,
    String onboardingHash,
    String promptVersion
  ) {
    String sql = """
      SELECT content
      FROM personalized_issue_summaries
      WHERE issue_id = :issueId
        AND onboarding_hash = :onboardingHash
        AND prompt_version = :promptVersion
      """;

    return jdbcTemplate
      .query(
        sql,
        new MapSqlParameterSource()
          .addValue(PARAM_ISSUE_ID, issueId)
          .addValue("onboardingHash", onboardingHash)
          .addValue("promptVersion", promptVersion),
        (rs, rowNum) -> rs.getString("content")
      )
      .stream()
      .findFirst();
  }

  public Optional<String> findPersonaContent(
    UUID personaId,
    UUID issueId,
    String personaSnapshotHash,
    String promptVersion
  ) {
    String sql = """
      SELECT content
      FROM persona_issue_summaries
      WHERE persona_id = :personaId
        AND issue_id = :issueId
        AND persona_snapshot_hash = :personaSnapshotHash
        AND prompt_version = :promptVersion
      """;

    return jdbcTemplate
      .query(
        sql,
        new MapSqlParameterSource()
          .addValue("personaId", personaId)
          .addValue(PARAM_ISSUE_ID, issueId)
          .addValue("personaSnapshotHash", personaSnapshotHash)
          .addValue("promptVersion", promptVersion),
        (rs, rowNum) -> rs.getString("content")
      )
      .stream()
      .findFirst();
  }

  public Optional<IssueSummaryContextRow> findIssueSummaryContext(UUID issueId) {
    String sql = """
      SELECT
        issues.id,
        issues.issue_type,
        issues.title_ko,
        issue_summaries.summary_ko,
        issue_summaries.background_ko
      FROM issues
      LEFT JOIN issue_summaries
        ON issue_summaries.issue_id = issues.id
       AND issue_summaries.status = 'READY'
      WHERE issues.id = :issueId
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of(PARAM_ISSUE_ID, issueId),
        (rs, rowNum) -> new IssueSummaryContextRow(
          rs.getObject("id", UUID.class),
          rs.getString("issue_type"),
          rs.getString("title_ko"),
          rs.getString("summary_ko"),
          rs.getString("background_ko")
        )
      )
      .stream()
      .findFirst();
  }

  public void upsertContent(
    UUID issueId,
    String onboardingHash,
    String content,
    String promptVersion
  ) {
    String sql = """
      INSERT INTO personalized_issue_summaries (
        issue_id,
        onboarding_hash,
        content,
        prompt_version,
        created_at,
        updated_at
      )
      VALUES (
        :issueId,
        :onboardingHash,
        :content,
        :promptVersion,
        NOW(),
        NOW()
      )
      ON CONFLICT (issue_id, onboarding_hash, prompt_version) DO UPDATE
      SET
        content = EXCLUDED.content,
        updated_at = NOW()
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("onboardingHash", onboardingHash)
        .addValue("content", content)
        .addValue("promptVersion", promptVersion)
    );
  }

  public void upsertPersonaContent(
    UUID personaId,
    UUID issueId,
    String personaSnapshotHash,
    String content,
    String promptVersion,
    String model
  ) {
    String sql = """
      INSERT INTO persona_issue_summaries (
        persona_id,
        issue_id,
        persona_snapshot_hash,
        content,
        prompt_version,
        model,
        created_at,
        updated_at
      )
      VALUES (
        :personaId,
        :issueId,
        :personaSnapshotHash,
        :content,
        :promptVersion,
        :model,
        NOW(),
        NOW()
      )
      ON CONFLICT (persona_id, issue_id, persona_snapshot_hash, prompt_version) DO UPDATE
      SET
        content = EXCLUDED.content,
        model = EXCLUDED.model,
        updated_at = NOW()
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue("personaId", personaId)
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("personaSnapshotHash", personaSnapshotHash)
        .addValue("content", content)
        .addValue("promptVersion", promptVersion)
        .addValue("model", model)
    );
  }

  public record IssueSummaryContextRow(
    UUID issueId,
    String issueType,
    String title,
    String summary,
    String background
  ) {}
}
