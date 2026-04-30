package zigubon.backend.domain.issue.repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CountryIssueFeedRepository {

  private static final ZoneId RESPONSE_ZONE = ZoneId.of("Asia/Seoul");

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public CountryIssueFeedRepository(NamedParameterJdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  public Optional<CountryRow> findCountryByIso3(String countryCode) {
    String sql = """
      SELECT id, iso3
      FROM countries
      WHERE UPPER(iso3) = UPPER(:countryCode)
        AND is_active = TRUE
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of("countryCode", countryCode),
        (rs, rowNum) -> new CountryRow(
          rs.getLong("id"),
          rs.getString("iso3")
        )
      )
      .stream()
      .findFirst();
  }

  public Optional<PipelineRunRow> findLatestPipelineRun() {
    String sql = """
      SELECT id, run_at
      FROM pipeline_runs
      ORDER BY run_at DESC
      LIMIT 1
      """;

    return findPipelineRun(sql, Map.of());
  }

  public Optional<PipelineRunRow> findPipelineRunById(Long pipelineRunId) {
    String sql = """
      SELECT id, run_at
      FROM pipeline_runs
      WHERE id = :pipelineRunId
      """;

    return findPipelineRun(sql, Map.of("pipelineRunId", pipelineRunId));
  }

  public Optional<PipelineRunRow> findLatestPipelineRunAsOf(OffsetDateTime asOf) {
    String sql = """
      SELECT id, run_at
      FROM pipeline_runs
      WHERE run_at <= :asOf
      ORDER BY run_at DESC
      LIMIT 1
      """;

    return findPipelineRun(sql, Map.of("asOf", asOf));
  }

  public List<IssueRow> findTopIssues(long countryId, long pipelineRunId) {
    String sql = """
      SELECT id, title_ko, summary_ko, hot_score
      FROM issues
      WHERE representative_country_id = :countryId
        AND pipeline_run_id = :pipelineRunId
        AND status = 'ACTIVE'
      ORDER BY hot_score DESC
      LIMIT 10
      """;

    return jdbcTemplate.query(
      sql,
      Map.of("countryId", countryId, "pipelineRunId", pipelineRunId),
      (rs, rowNum) -> new IssueRow(
        rs.getObject("id", UUID.class),
        rs.getString("title_ko"),
        rs.getString("summary_ko"),
        rs.getBigDecimal("hot_score")
      )
    );
  }

  public List<SubIssueRow> findSubIssues(Collection<UUID> issueIds) {
    if (issueIds.isEmpty()) {
      return List.of();
    }

    String sql = """
      SELECT id, issue_id, title_ko, summary_ko, hot_score
      FROM sub_issues
      WHERE issue_id IN (:issueIds)
      ORDER BY issue_id, hot_score DESC
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("issueIds", issueIds),
      (rs, rowNum) -> new SubIssueRow(
        rs.getObject("id", UUID.class),
        rs.getObject("issue_id", UUID.class),
        rs.getString("title_ko"),
        rs.getString("summary_ko"),
        rs.getBigDecimal("hot_score")
      )
    );
  }

  public List<IssueArticleRow> findIssueSummaryArticles(Collection<UUID> issueIds) {
    if (issueIds.isEmpty()) {
      return List.of();
    }

    String sql = """
      SELECT
        issue_summary_articles.issue_id,
        articles.id,
        COALESCE(articles.translated_title_ko, articles.original_title) AS title,
        articles.url,
        news_sources.name AS source_name,
        articles.published_at
      FROM issue_summary_articles
      JOIN articles ON articles.id = issue_summary_articles.article_id
      JOIN news_sources ON news_sources.id = articles.source_id
      WHERE issue_summary_articles.issue_id IN (:issueIds)
      ORDER BY issue_summary_articles.issue_id, issue_summary_articles.source_rank
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("issueIds", issueIds),
      (rs, rowNum) -> new IssueArticleRow(
        rs.getObject("issue_id", UUID.class),
        toArticleRow(rs)
      )
    );
  }

  public List<SubIssueArticleRow> findSubIssueSummaryArticles(
    Collection<UUID> subIssueIds
  ) {
    if (subIssueIds.isEmpty()) {
      return List.of();
    }

    String sql = """
      SELECT
        sub_issue_summary_articles.sub_issue_id,
        articles.id,
        COALESCE(articles.translated_title_ko, articles.original_title) AS title,
        articles.url,
        news_sources.name AS source_name,
        articles.published_at
      FROM sub_issue_summary_articles
      JOIN articles ON articles.id = sub_issue_summary_articles.article_id
      JOIN news_sources ON news_sources.id = articles.source_id
      WHERE sub_issue_summary_articles.sub_issue_id IN (:subIssueIds)
      ORDER BY sub_issue_summary_articles.sub_issue_id,
        sub_issue_summary_articles.source_rank
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("subIssueIds", subIssueIds),
      (rs, rowNum) -> new SubIssueArticleRow(
        rs.getObject("sub_issue_id", UUID.class),
        toArticleRow(rs)
      )
    );
  }

  private Optional<PipelineRunRow> findPipelineRun(
    String sql,
    Map<String, ?> parameters
  ) {
    return jdbcTemplate
      .query(
        sql,
        parameters,
        (rs, rowNum) -> new PipelineRunRow(
          rs.getLong("id"),
          getOffsetDateTime(rs, "run_at")
        )
      )
      .stream()
      .findFirst();
  }

  private ArticleRow toArticleRow(ResultSet rs) throws SQLException {
    return new ArticleRow(
      rs.getObject("id", UUID.class),
      rs.getString("title"),
      rs.getString("url"),
      rs.getString("source_name"),
      getOffsetDateTime(rs, "published_at")
    );
  }

  private OffsetDateTime getOffsetDateTime(ResultSet rs, String columnName)
    throws SQLException {
    Object value = rs.getObject(columnName);
    if (value == null) {
      return null;
    }

    if (value instanceof OffsetDateTime offsetDateTime) {
      return offsetDateTime.atZoneSameInstant(RESPONSE_ZONE).toOffsetDateTime();
    }

    if (value instanceof Timestamp timestamp) {
      return timestamp.toInstant().atZone(RESPONSE_ZONE).toOffsetDateTime();
    }

    throw new SQLException("Unsupported timestamp type: " + value.getClass());
  }

  public record CountryRow(long id, String countryCode) {}

  public record PipelineRunRow(long id, OffsetDateTime runAt) {}

  public record IssueRow(
    UUID id,
    String title,
    String summary,
    BigDecimal hotScore
  ) {}

  public record SubIssueRow(
    UUID id,
    UUID issueId,
    String title,
    String summary,
    BigDecimal hotScore
  ) {}

  public record ArticleRow(
    UUID id,
    String title,
    String url,
    String sourceName,
    OffsetDateTime publishedAt
  ) {}

  public record IssueArticleRow(UUID issueId, ArticleRow article) {}

  public record SubIssueArticleRow(UUID subIssueId, ArticleRow article) {}
}
