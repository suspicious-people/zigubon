package zigubon.backend.domain.issue.repository;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

@Repository
public class PersonalizedIssueRecommendationReasonCacheRepository {

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public PersonalizedIssueRecommendationReasonCacheRepository(
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Map<RecommendationReasonCacheKey, String> findCachedReasons(
    UUID personaId,
    String personaSnapshotHash,
    String promptVersion,
    List<RecommendationReasonCacheKey> keys
  ) {
    if (keys == null || keys.isEmpty()) {
      return Map.of();
    }

    Set<RecommendationReasonCacheKey> requestedKeys = new HashSet<>(keys);
    List<UUID> issueIds = keys
      .stream()
      .map(RecommendationReasonCacheKey::issueId)
      .distinct()
      .toList();

    String sql = """
      SELECT issue_id, issue_context_hash, reason
      FROM persona_issue_recommendation_reasons
      WHERE persona_id = :personaId
        AND persona_snapshot_hash = :personaSnapshotHash
        AND prompt_version = :promptVersion
        AND issue_id IN (:issueIds)
      """;

    Map<RecommendationReasonCacheKey, String> reasons = new HashMap<>();
    jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue("personaId", personaId)
        .addValue("personaSnapshotHash", personaSnapshotHash)
        .addValue("promptVersion", promptVersion)
        .addValue("issueIds", issueIds),
      rs -> {
        RecommendationReasonCacheKey key = new RecommendationReasonCacheKey(
          rs.getObject("issue_id", UUID.class),
          rs.getString("issue_context_hash")
        );
        if (requestedKeys.contains(key)) {
          reasons.put(key, rs.getString("reason"));
        }
      }
    );
    return reasons;
  }

  public void upsertReasons(
    UUID personaId,
    String personaSnapshotHash,
    String promptVersion,
    List<RecommendationReasonCacheWrite> writes
  ) {
    if (writes == null || writes.isEmpty()) {
      return;
    }

    String sql = """
      INSERT INTO persona_issue_recommendation_reasons (
        persona_id,
        issue_id,
        persona_snapshot_hash,
        issue_context_hash,
        reason,
        prompt_version,
        model,
        source,
        created_at,
        updated_at
      )
      VALUES (
        :personaId,
        :issueId,
        :personaSnapshotHash,
        :issueContextHash,
        :reason,
        :promptVersion,
        :model,
        :source,
        NOW(),
        NOW()
      )
      ON CONFLICT (
        persona_id,
        issue_id,
        persona_snapshot_hash,
        issue_context_hash,
        prompt_version
      ) DO UPDATE
      SET
        reason = EXCLUDED.reason,
        model = EXCLUDED.model,
        source = EXCLUDED.source,
        updated_at = NOW()
      """;

    SqlParameterSource[] parameters = writes
      .stream()
      .map(write ->
        new MapSqlParameterSource()
          .addValue("personaId", personaId)
          .addValue("issueId", write.issueId())
          .addValue("personaSnapshotHash", personaSnapshotHash)
          .addValue("issueContextHash", write.issueContextHash())
          .addValue("reason", write.reason())
          .addValue("promptVersion", promptVersion)
          .addValue("model", write.model())
          .addValue("source", write.source())
      )
      .toArray(SqlParameterSource[]::new);

    jdbcTemplate.batchUpdate(sql, parameters);
  }

  public record RecommendationReasonCacheKey(
    UUID issueId,
    String issueContextHash
  ) {}

  public record RecommendationReasonCacheWrite(
    UUID issueId,
    String issueContextHash,
    String reason,
    String model,
    String source
  ) {}
}
