package zigubon.backend.domain.auth.repository;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class UserOnboardingEmbeddingRepository {

  private static final String USER_ID_PARAM = "userId";

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public UserOnboardingEmbeddingRepository(
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Optional<String> findEmbeddingHash(UUID userId) {
    String sql = """
      SELECT embedding_hash
      FROM user_onboarding_embeddings
      WHERE user_id = :userId
      """;

    List<String> hashes = jdbcTemplate.query(
      sql,
      Map.of(USER_ID_PARAM, userId),
      (rs, rowNum) -> rs.getString("embedding_hash")
    );
    return hashes.stream().findFirst();
  }

  public List<UUID> findProfileUserIds(int limit) {
    String sql = """
      SELECT user_id
      FROM user_profiles
      ORDER BY updated_at ASC, user_id ASC
      LIMIT :limit
      """;

    return jdbcTemplate.query(
      sql,
      Map.of("limit", limit),
      (rs, rowNum) -> rs.getObject("user_id", UUID.class)
    );
  }

  public void upsert(
    UUID userId,
    List<Double> embedding,
    String embeddingText,
    String embeddingHash,
    String embeddingVersion,
    String embeddingModel
  ) {
    String sql = """
      INSERT INTO user_onboarding_embeddings (
        user_id,
        embedding,
        embedding_text,
        embedding_hash,
        embedding_version,
        embedding_model,
        created_at,
        updated_at
      )
      VALUES (
        :userId,
        CAST(:embedding AS vector),
        :embeddingText,
        :embeddingHash,
        :embeddingVersion,
        :embeddingModel,
        NOW(),
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE
      SET
        embedding = EXCLUDED.embedding,
        embedding_text = EXCLUDED.embedding_text,
        embedding_hash = EXCLUDED.embedding_hash,
        embedding_version = EXCLUDED.embedding_version,
        embedding_model = EXCLUDED.embedding_model,
        updated_at = NOW()
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue(USER_ID_PARAM, userId)
        .addValue("embedding", toVectorLiteral(embedding))
        .addValue("embeddingText", embeddingText)
        .addValue("embeddingHash", embeddingHash)
        .addValue("embeddingVersion", embeddingVersion)
        .addValue("embeddingModel", embeddingModel)
    );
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
}
