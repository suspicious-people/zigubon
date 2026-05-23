package zigubon.backend.domain.issue.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.sql.Array;
import java.sql.SQLException;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class PersonalizedIssueSummaryRepository {

  private static final String PARAM_ISSUE_ID = "issueId";
  private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
  private static final TypeReference<List<String>> STRING_LIST_TYPE =
    new TypeReference<>() {};

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public PersonalizedIssueSummaryRepository(
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Optional<CachedPersonaContentRow> findPersonaContent(
    UUID personaId,
    UUID issueId,
    String personaSnapshotHash,
    String promptVersion
  ) {
    String sql = """
      SELECT
        content,
        COALESCE(highlight_keywords, '[]'::jsonb)::text AS highlight_keywords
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
        (rs, rowNum) -> new CachedPersonaContentRow(
          rs.getString("content"),
          readStringJsonArray(rs.getString("highlight_keywords"))
        )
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
        issue_summaries.background_ko,
        ARRAY(
          SELECT jsonb_array_elements_text(
            COALESCE(issue_summaries.keywords, '[]'::jsonb)
          )
        ) AS keywords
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
          rs.getString("background_ko"),
          readStringArray(rs.getArray("keywords"))
        )
      )
      .stream()
      .findFirst();
  }

  public void upsertPersonaContent(
    UUID personaId,
    UUID issueId,
    String personaSnapshotHash,
    String content,
    String promptVersion,
    String model,
    List<String> highlightKeywords
  ) {
    String sql = """
      INSERT INTO persona_issue_summaries (
        persona_id,
        issue_id,
        persona_snapshot_hash,
        content,
        prompt_version,
        model,
        highlight_keywords,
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
        CAST(:highlightKeywords AS jsonb),
        NOW(),
        NOW()
      )
      ON CONFLICT (persona_id, issue_id, persona_snapshot_hash, prompt_version) DO UPDATE
      SET
        content = EXCLUDED.content,
        model = EXCLUDED.model,
        highlight_keywords = EXCLUDED.highlight_keywords,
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
        .addValue("highlightKeywords", toStringJsonArray(highlightKeywords))
    );
  }

  public void updatePersonaHighlightKeywords(
    UUID personaId,
    UUID issueId,
    String personaSnapshotHash,
    String promptVersion,
    List<String> highlightKeywords
  ) {
    String sql = """
      UPDATE persona_issue_summaries
      SET
        highlight_keywords = CAST(:highlightKeywords AS jsonb),
        updated_at = NOW()
      WHERE persona_id = :personaId
        AND issue_id = :issueId
        AND persona_snapshot_hash = :personaSnapshotHash
        AND prompt_version = :promptVersion
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue("personaId", personaId)
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("personaSnapshotHash", personaSnapshotHash)
        .addValue("promptVersion", promptVersion)
        .addValue("highlightKeywords", toStringJsonArray(highlightKeywords))
    );
  }

  public List<HighlightCandidateScoreRow> rankHighlightCandidatesByPersonaEmbedding(
    UUID personaId,
    List<EmbeddedHighlightCandidateRow> candidates
  ) {
    if (candidates == null || candidates.isEmpty()) {
      return List.of();
    }

    List<EmbeddedHighlightCandidateRow> validCandidates = candidates
      .stream()
      .filter(candidate ->
        candidate.label() != null &&
        !candidate.label().isBlank() &&
        candidate.embedding() != null &&
        !candidate.embedding().isEmpty()
      )
      .toList();
    if (validCandidates.isEmpty()) {
      return List.of();
    }

    String valuesSql = IntStream
      .range(0, validCandidates.size())
      .boxed()
      .map(index ->
        "(:label" + index + ", CAST(:embedding" + index + " AS vector), :sourceRank" + index + ")"
      )
      .collect(Collectors.joining(",\n        "));

    String sql = """
      WITH candidates(label, embedding, source_rank) AS (
        VALUES
        %s
      )
      SELECT
        candidates.label,
        CAST(1 - (candidates.embedding <=> persona_embeddings.embedding) AS NUMERIC) AS similarity
      FROM candidates
      JOIN persona_embeddings
        ON persona_embeddings.persona_id = :personaId
       AND persona_embeddings.embedding IS NOT NULL
      ORDER BY similarity DESC NULLS LAST, candidates.source_rank ASC
      """.formatted(valuesSql);

    MapSqlParameterSource parameters = new MapSqlParameterSource()
      .addValue("personaId", personaId);
    for (int index = 0; index < validCandidates.size(); index++) {
      EmbeddedHighlightCandidateRow candidate = validCandidates.get(index);
      parameters
        .addValue("label" + index, candidate.label())
        .addValue("embedding" + index, toVectorLiteral(candidate.embedding()))
        .addValue("sourceRank" + index, index);
    }

    return jdbcTemplate.query(
      sql,
      parameters,
      (rs, rowNum) -> new HighlightCandidateScoreRow(
        rs.getString("label"),
        rs.getBigDecimal("similarity")
      )
    );
  }

  public List<PersonalizedEvidenceArticleRow> findPersonaMatchedEvidenceArticles(
    UUID issueId,
    UUID personaId,
    int limit
  ) {
    if (limit <= 0) {
      return List.of();
    }

    String sql = """
      WITH persona_embedding AS (
        SELECT persona_embeddings.embedding
        FROM persona_embeddings
        WHERE persona_embeddings.persona_id = :personaId
          AND persona_embeddings.embedding IS NOT NULL
      ),
      candidate_articles AS (
        SELECT
          issue_articles.article_id,
          issue_articles.cluster_score,
          NULL::integer AS source_rank,
          0 AS source_priority
        FROM issue_articles
        WHERE issue_articles.issue_id = :issueId

        UNION ALL

        SELECT
          issue_summary_articles.article_id,
          NULL::numeric AS cluster_score,
          issue_summary_articles.source_rank,
          1 AS source_priority
        FROM issue_summary_articles
        WHERE issue_summary_articles.issue_id = :issueId
      ),
      deduped_articles AS (
        SELECT DISTINCT ON (candidate_articles.article_id)
          candidate_articles.article_id,
          candidate_articles.cluster_score,
          candidate_articles.source_rank,
          candidate_articles.source_priority
        FROM candidate_articles
        ORDER BY
          candidate_articles.article_id,
          candidate_articles.source_priority ASC,
          candidate_articles.source_rank ASC NULLS LAST,
          candidate_articles.cluster_score DESC NULLS LAST
      )
      SELECT
        articles.id,
        COALESCE(
          NULLIF(BTRIM(articles.translated_title_ko), ''),
          articles.original_title
        ) AS title,
        COALESCE(
          NULLIF(articles.original_content, ''),
          NULLIF(BTRIM(articles.translated_title_ko), ''),
          articles.original_title
        ) AS content,
        articles.url,
        news_sources.name AS source_name,
        articles.published_at,
        articles.original_language,
        articles.category,
        deduped_articles.cluster_score,
        CAST(1 - (articles.embedding <=> persona_embedding.embedding) AS NUMERIC) AS persona_similarity
      FROM deduped_articles
      JOIN articles ON articles.id = deduped_articles.article_id
      JOIN news_sources ON news_sources.id = articles.source_id
      CROSS JOIN persona_embedding
      WHERE articles.embedding IS NOT NULL
      ORDER BY
        articles.embedding <=> persona_embedding.embedding,
        deduped_articles.source_priority ASC,
        deduped_articles.source_rank ASC NULLS LAST,
        articles.published_at DESC NULLS LAST
      LIMIT :limit
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("personaId", personaId)
        .addValue("limit", limit),
      (rs, rowNum) -> new PersonalizedEvidenceArticleRow(
        rs.getObject("id", UUID.class),
        rs.getString("title"),
        rs.getString("content"),
        rs.getString("url"),
        rs.getString("source_name"),
        rs.getObject("published_at", java.time.OffsetDateTime.class),
        rs.getString("original_language"),
        rs.getString("category"),
        rs.getBigDecimal("cluster_score"),
        rs.getBigDecimal("persona_similarity")
      )
    );
  }

  public record IssueSummaryContextRow(
    UUID issueId,
    String issueType,
    String title,
    String summary,
    String background,
    List<String> keywords
  ) {}

  public record CachedPersonaContentRow(
    String content,
    List<String> highlightKeywords
  ) {}

  public record EmbeddedHighlightCandidateRow(
    String label,
    List<Double> embedding
  ) {}

  public record HighlightCandidateScoreRow(
    String label,
    BigDecimal similarity
  ) {}

  public record PersonalizedEvidenceArticleRow(
    UUID id,
    String title,
    String content,
    String url,
    String sourceName,
    java.time.OffsetDateTime publishedAt,
    String language,
    String category,
    BigDecimal clusterScore,
    BigDecimal personaSimilarity
  ) {}

  private List<String> readStringArray(Array array) throws SQLException {
    if (array == null) {
      return List.of();
    }
    Object value = array.getArray();
    if (value instanceof String[] items) {
      return List.of(items);
    }
    if (value instanceof Object[] items) {
      return java.util.Arrays.stream(items)
        .map(item -> item == null ? "" : item.toString())
        .filter(item -> !item.isBlank())
        .toList();
    }
    return Collections.emptyList();
  }

  private List<String> readStringJsonArray(String value) {
    if (value == null || value.isBlank()) {
      return List.of();
    }
    try {
      return OBJECT_MAPPER
        .readValue(value, STRING_LIST_TYPE)
        .stream()
        .filter(item -> item != null && !item.isBlank())
        .toList();
    } catch (JsonProcessingException exception) {
      return List.of();
    }
  }

  private String toStringJsonArray(List<String> values) {
    try {
      return OBJECT_MAPPER.writeValueAsString(
        values == null
          ? List.of()
          : values
            .stream()
            .filter(value -> value != null && !value.isBlank())
            .distinct()
            .toList()
      );
    } catch (JsonProcessingException exception) {
      throw new IllegalArgumentException("highlightKeywords is invalid.", exception);
    }
  }

  private String toVectorLiteral(List<Double> embedding) {
    if (embedding == null || embedding.isEmpty()) {
      throw new IllegalArgumentException("embedding is required.");
    }
    return embedding
      .stream()
      .map(value -> {
        if (value == null || value.isNaN() || value.isInfinite()) {
          throw new IllegalArgumentException("embedding contains invalid value.");
        }
        return Double.toString(value);
      })
      .collect(Collectors.joining(",", "[", "]"));
  }
}
