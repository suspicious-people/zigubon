package zigubon.backend.domain.issue.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CountryIssueFeedRepository {

  private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
  private static final TypeReference<List<String>> STRING_LIST_TYPE =
    new TypeReference<>() {};
  private static final ZoneId RESPONSE_ZONE = ZoneId.of("Asia/Seoul");
  private static final String ISSUE_TITLE_PLACEHOLDER = "이슈 분석 중";
  private static final String PARAM_PIPELINE_RUN_ID = "pipelineRunId";
  private static final String PARAM_ISSUE_ID = "issueId";
  private static final String COLUMN_TITLE_KO = "title_ko";
  private static final String COLUMN_SUMMARY_KO = "summary_ko";
  private static final String COLUMN_BACKGROUND_KO = "background_ko";
  private static final String COLUMN_HOT_SCORE = "hot_score";
  private static final int DISPLAY_ROOT_TARGET_COUNT = 10;
  private static final int SUMMARY_SOURCE_ARTICLE_PAGE_SIZE = 20;

  private final NamedParameterJdbcTemplate jdbcTemplate;
  private final boolean vectorExpansionEnabled;
  private final boolean vectorExpansionIncludeSubIssues;
  private final int vectorExpansionLimit;
  private final int vectorExpansionLookbackDays;
  private final int vectorExpansionHnswEfSearch;

  public CountryIssueFeedRepository(
    NamedParameterJdbcTemplate jdbcTemplate,
    @Value("${app.issue-summary.vector-expansion.enabled:false}")
    boolean vectorExpansionEnabled,
    @Value("${app.issue-summary.vector-expansion.include-sub-issues:false}")
    boolean vectorExpansionIncludeSubIssues,
    @Value("${app.issue-summary.vector-expansion.limit:50}")
    int vectorExpansionLimit,
    @Value("${app.issue-summary.vector-expansion.lookback-days:3}")
    int vectorExpansionLookbackDays,
    @Value("${app.issue-summary.vector-expansion.hnsw-ef-search:100}")
    int vectorExpansionHnswEfSearch
  ) {
    this.jdbcTemplate = jdbcTemplate;
    this.vectorExpansionEnabled = vectorExpansionEnabled;
    this.vectorExpansionIncludeSubIssues = vectorExpansionIncludeSubIssues;
    this.vectorExpansionLimit = vectorExpansionLimit;
    this.vectorExpansionLookbackDays = vectorExpansionLookbackDays;
    this.vectorExpansionHnswEfSearch = vectorExpansionHnswEfSearch;
  }

  public Optional<CountryRow> findCountryByIso3(String countryCode) {
    String sql = """
      SELECT id, iso3
      FROM countries
      WHERE (
          UPPER(iso3) = UPPER(:countryCode)
          OR UPPER(iso2) = UPPER(:countryCode)
        )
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

  public List<ActiveCountryRow> findActiveCountries() {
    String sql = """
      SELECT iso3, iso2, name_ko, name_en
      FROM countries
      WHERE is_active = TRUE
      ORDER BY iso3
      """;

    return jdbcTemplate.query(
      sql,
      Map.of(),
      (rs, rowNum) -> new ActiveCountryRow(
        rs.getString("iso3"),
        rs.getString("iso2"),
        rs.getString("name_ko"),
        rs.getString("name_en")
      )
    );
  }

  public List<PerspectiveSearchCountryRow> findPerspectiveSearchCountries() {
    String sql = """
      SELECT
        countries.iso3,
        countries.iso2,
        countries.name_ko,
        countries.name_en,
        country_perspective_search_countries.search_lang,
        country_perspective_search_countries.brave_country_code
      FROM country_perspective_search_countries
      JOIN countries
        ON countries.id = country_perspective_search_countries.country_id
      WHERE country_perspective_search_countries.is_enabled = TRUE
      ORDER BY
        country_perspective_search_countries.sort_order,
        countries.name_ko,
        countries.iso3
      """;

    return jdbcTemplate.query(
      sql,
      Map.of(),
      (rs, rowNum) -> new PerspectiveSearchCountryRow(
        rs.getString("iso3"),
        rs.getString("iso2"),
        rs.getString("name_ko"),
        rs.getString("name_en"),
        rs.getString("search_lang"),
        rs.getString("brave_country_code")
      )
    );
  }

  public Optional<PipelineRunRow> findLatestPipelineRun() {
    String sql = """
      SELECT id, run_at
      FROM pipeline_runs
      WHERE status = 'COMPLETED'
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
        AND status = 'COMPLETED'
      """;

    return findPipelineRun(sql, Map.of(PARAM_PIPELINE_RUN_ID, pipelineRunId));
  }

  public Optional<PipelineRunRow> findLatestPipelineRunAsOf(OffsetDateTime asOf) {
    String sql = """
      SELECT id, run_at
      FROM pipeline_runs
      WHERE DATE_TRUNC('hour', run_at) <= DATE_TRUNC('hour', CAST(:asOf AS TIMESTAMPTZ))
        AND status = 'COMPLETED'
      ORDER BY run_at DESC
      LIMIT 1
      """;

    return findPipelineRun(sql, Map.of("asOf", asOf));
  }

  public List<PipelineRunRow> findCompletedPipelineRunsBetween(
    OffsetDateTime from,
    OffsetDateTime to
  ) {
    String sql = """
      SELECT pipeline_runs.id, pipeline_runs.run_at
      FROM pipeline_runs
      WHERE pipeline_runs.run_at >= CAST(:from AS TIMESTAMPTZ)
        AND pipeline_runs.run_at <= CAST(:to AS TIMESTAMPTZ)
        AND pipeline_runs.status = 'COMPLETED'
        AND EXISTS (
          SELECT 1
          FROM pipeline_run_top_issues
          WHERE pipeline_run_top_issues.pipeline_run_id = pipeline_runs.id
        )
      ORDER BY pipeline_runs.run_at ASC
      """;

    return jdbcTemplate.query(
      sql,
      Map.of("from", from, "to", to),
      (rs, rowNum) -> toPipelineRunRow(rs)
    );
  }

  public Optional<PipelineRunRow> findLatestDisplayablePipelineRunForCountry(
    long countryId
  ) {
    String sql = """
      WITH displayable_runs AS (
        SELECT
          pipeline_run_top_issues.pipeline_run_id,
          COUNT(*) AS valid_root_count
        FROM pipeline_run_top_issues
        JOIN issues ON issues.id = pipeline_run_top_issues.issue_id
        WHERE pipeline_run_top_issues.country_id = :countryId
          AND issues.issue_type = 'ROOT'
          AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
          AND BTRIM(issues.title_ko) <> :placeholderTitle
        GROUP BY pipeline_run_top_issues.pipeline_run_id
      )
      SELECT pipeline_runs.id, pipeline_runs.run_at
      FROM pipeline_runs
      JOIN displayable_runs ON displayable_runs.pipeline_run_id = pipeline_runs.id
      WHERE pipeline_runs.status = 'COMPLETED'
      ORDER BY
        CASE
          WHEN displayable_runs.valid_root_count >= :targetCount THEN 0
          ELSE 1
        END,
        pipeline_runs.run_at DESC
      LIMIT 1
      """;

    return findPipelineRun(
      sql,
      Map.of(
        "countryId",
        countryId,
        "placeholderTitle",
        ISSUE_TITLE_PLACEHOLDER,
        "targetCount",
        DISPLAY_ROOT_TARGET_COUNT
      )
    );
  }

  public Optional<PipelineRunRow> findLatestDisplayablePipelineRunForCountryAsOf(
    long countryId,
    OffsetDateTime asOf
  ) {
    String sql = """
      WITH displayable_runs AS (
        SELECT
          pipeline_run_top_issues.pipeline_run_id,
          COUNT(*) AS valid_root_count
        FROM pipeline_run_top_issues
        JOIN issues ON issues.id = pipeline_run_top_issues.issue_id
        WHERE pipeline_run_top_issues.country_id = :countryId
          AND issues.issue_type = 'ROOT'
          AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
          AND BTRIM(issues.title_ko) <> :placeholderTitle
        GROUP BY pipeline_run_top_issues.pipeline_run_id
      )
      SELECT pipeline_runs.id, pipeline_runs.run_at
      FROM pipeline_runs
      JOIN displayable_runs ON displayable_runs.pipeline_run_id = pipeline_runs.id
      WHERE DATE_TRUNC('hour', pipeline_runs.run_at) <= DATE_TRUNC('hour', CAST(:asOf AS TIMESTAMPTZ))
        AND pipeline_runs.status = 'COMPLETED'
      ORDER BY
        CASE
          WHEN displayable_runs.valid_root_count >= :targetCount THEN 0
          ELSE 1
        END,
        pipeline_runs.run_at DESC
      LIMIT 1
      """;

    return findPipelineRun(
      sql,
      Map.of(
        "countryId",
        countryId,
        "asOf",
        asOf,
        "placeholderTitle",
        ISSUE_TITLE_PLACEHOLDER,
        "targetCount",
        DISPLAY_ROOT_TARGET_COUNT
      )
    );
  }

  public List<IssueRow> findTopIssues(
    long countryId,
    long pipelineRunId,
    String promptVersion
  ) {
    String sql = """
      SELECT
        issues.id,
        issues.title_ko,
        issues.first_detected_at,
        issues.last_detected_at,
        CASE
          WHEN issue_summaries.status = 'READY'
          THEN issue_summaries.summary_ko
        END AS summary_ko,
        CASE
          WHEN issue_summaries.status = 'READY'
          THEN issue_summaries.background_ko
        END AS background_ko,
        CASE
          WHEN issue_summaries.status = 'READY'
          THEN issue_summaries.keywords::text
        END AS summary_keywords,
        COALESCE(pipeline_run_top_issues.hot_score, issues.hot_score) AS hot_score,
        COALESCE(issue_summaries.status, 'PENDING') AS summary_status,
        issue_summaries.prompt_version,
        COALESCE(issue_summaries.fallback_type, 'NORMAL') AS summary_fallback_type,
        issue_summaries.failure_reason,
        issue_summaries.failure_detail,
        (
          SELECT COUNT(*)
          FROM issue_articles
          WHERE issue_articles.issue_id = issues.id
        ) AS source_article_count,
        (
          SELECT COUNT(*)
          FROM issue_summary_articles
          WHERE issue_summary_articles.issue_id = issues.id
        ) AS used_article_count
      FROM pipeline_run_top_issues
      JOIN issues ON issues.id = pipeline_run_top_issues.issue_id
      LEFT JOIN issue_summaries
        ON issue_summaries.issue_id = issues.id
      WHERE pipeline_run_top_issues.country_id = :countryId
        AND pipeline_run_top_issues.pipeline_run_id = :pipelineRunId
        AND issues.issue_type = 'ROOT'
        AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
        AND BTRIM(issues.title_ko) <> :placeholderTitle
      ORDER BY pipeline_run_top_issues.rank ASC
      LIMIT 10
      """;

    return jdbcTemplate.query(
      sql,
      Map.of(
        "countryId",
        countryId,
        PARAM_PIPELINE_RUN_ID,
        pipelineRunId,
        "promptVersion",
        promptVersion,
        "placeholderTitle",
        ISSUE_TITLE_PLACEHOLDER
      ),
      (rs, rowNum) -> new IssueRow(
        rs.getObject("id", UUID.class),
        rs.getString(COLUMN_TITLE_KO),
        getOffsetDateTime(rs, "first_detected_at"),
        getOffsetDateTime(rs, "last_detected_at"),
        rs.getString(COLUMN_SUMMARY_KO),
        rs.getString(COLUMN_BACKGROUND_KO),
        readStringList(rs, "summary_keywords"),
        rs.getBigDecimal(COLUMN_HOT_SCORE),
        rs.getString("summary_status"),
        rs.getString("prompt_version"),
        rs.getString("summary_fallback_type"),
        rs.getString("failure_reason"),
        rs.getString("failure_detail"),
        rs.getInt("source_article_count"),
        rs.getInt("used_article_count")
      )
    );
  }

  public List<IssueOverviewRow> findCountryIssueOverviews(
    Long pipelineRunId,
    OffsetDateTime asOf
  ) {
    MapSqlParameterSource params = new MapSqlParameterSource();
    String selectedRunsSql;

    if (pipelineRunId != null) {
      params.addValue(PARAM_PIPELINE_RUN_ID, pipelineRunId);
      selectedRunsSql =
        """
        SELECT
          countries.id AS country_id,
          countries.iso3 AS country_code,
          pipeline_runs.id AS pipeline_run_id,
          pipeline_runs.run_at
        FROM countries
        JOIN pipeline_runs
          ON pipeline_runs.id = :pipelineRunId
          AND pipeline_runs.status = 'COMPLETED'
        WHERE countries.is_active = TRUE
        """;
    } else {
      if (asOf != null) {
        params.addValue("asOf", asOf);
      }
      String asOfCondition = asOf == null
        ? ""
        : """
          AND DATE_TRUNC('hour', pipeline_runs.run_at) <= DATE_TRUNC('hour', CAST(:asOf AS TIMESTAMPTZ))
        """;
      selectedRunsSql =
        """
        WITH displayable_runs AS (
          SELECT
            countries.id AS country_id,
            countries.iso3 AS country_code,
            pipeline_runs.id AS pipeline_run_id,
            pipeline_runs.run_at,
            COUNT(*) AS valid_root_count
          FROM countries
          JOIN pipeline_run_top_issues
            ON pipeline_run_top_issues.country_id = countries.id
          JOIN pipeline_runs
            ON pipeline_runs.id = pipeline_run_top_issues.pipeline_run_id
          JOIN issues
            ON issues.id = pipeline_run_top_issues.issue_id
          WHERE countries.is_active = TRUE
            AND pipeline_runs.status = 'COMPLETED'
            AND issues.issue_type = 'ROOT'
            AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
            AND BTRIM(issues.title_ko) <> :placeholderTitle
        """ +
        asOfCondition +
        """
          GROUP BY
            countries.id,
            countries.iso3,
            pipeline_runs.id,
            pipeline_runs.run_at
        ),
        ranked_runs AS (
          SELECT
            displayable_runs.*,
            ROW_NUMBER() OVER (
              PARTITION BY displayable_runs.country_id
              ORDER BY
                CASE
                  WHEN displayable_runs.valid_root_count >= :targetCount THEN 0
                  ELSE 1
                END,
                displayable_runs.run_at DESC
            ) AS run_rank
          FROM displayable_runs
        )
        SELECT
          country_id,
          country_code,
          pipeline_run_id,
          run_at
        FROM ranked_runs
        WHERE run_rank = 1
        """;
      params.addValue("targetCount", DISPLAY_ROOT_TARGET_COUNT);
      params.addValue("placeholderTitle", ISSUE_TITLE_PLACEHOLDER);
    }

    String sql =
      """
      WITH selected_runs AS (
      """ +
      selectedRunsSql +
      """
      ),
      ranked_issues AS (
        SELECT
          selected_runs.country_code,
          selected_runs.pipeline_run_id,
          selected_runs.run_at,
          issues.id,
          issues.title_ko,
          issues.first_detected_at,
          issues.last_detected_at,
          COALESCE(pipeline_run_top_issues.hot_score, issues.hot_score) AS hot_score,
          CASE
            WHEN issue_summaries.status = 'READY'
            THEN issue_summaries.summary_ko
          END AS summary_ko,
          CASE
            WHEN issue_summaries.status = 'READY'
            THEN issue_summaries.background_ko
          END AS background_ko,
          COALESCE(issue_summaries.status, 'PENDING') AS summary_status,
          issue_summaries.prompt_version,
          COALESCE(issue_summaries.fallback_type, 'NORMAL') AS summary_fallback_type,
          issue_summaries.failure_reason,
          issue_summaries.failure_detail,
          (
            SELECT COUNT(*)
            FROM issue_articles
            WHERE issue_articles.issue_id = issues.id
          ) AS source_article_count,
          (
            SELECT COUNT(*)
            FROM issue_summary_articles
            WHERE issue_summary_articles.issue_id = issues.id
          ) AS used_article_count,
          ROW_NUMBER() OVER (
            PARTITION BY selected_runs.country_code
            ORDER BY pipeline_run_top_issues.rank ASC
          ) AS issue_rank
        FROM selected_runs
        JOIN pipeline_run_top_issues
          ON pipeline_run_top_issues.country_id = selected_runs.country_id
          AND pipeline_run_top_issues.pipeline_run_id = selected_runs.pipeline_run_id
        JOIN issues
          ON issues.id = pipeline_run_top_issues.issue_id
        LEFT JOIN issue_summaries
          ON issue_summaries.issue_id = issues.id
        WHERE issues.issue_type = 'ROOT'
          AND NULLIF(BTRIM(issues.title_ko), '') IS NOT NULL
          AND BTRIM(issues.title_ko) <> :placeholderTitle
      )
      SELECT *
      FROM ranked_issues
      WHERE issue_rank <= 10
      ORDER BY country_code, issue_rank
      """;

    params.addValue("placeholderTitle", ISSUE_TITLE_PLACEHOLDER);

    return jdbcTemplate.query(
      sql,
      params,
      (rs, rowNum) ->
        new IssueOverviewRow(
          rs.getString("country_code"),
          new PipelineRunRow(
            rs.getLong("pipeline_run_id"),
            getOffsetDateTime(rs, "run_at")
          ),
          new IssueRow(
            rs.getObject("id", UUID.class),
            rs.getString(COLUMN_TITLE_KO),
            getOffsetDateTime(rs, "first_detected_at"),
            getOffsetDateTime(rs, "last_detected_at"),
            rs.getString(COLUMN_SUMMARY_KO),
            rs.getString(COLUMN_BACKGROUND_KO),
            List.of(),
            rs.getBigDecimal(COLUMN_HOT_SCORE),
            rs.getString("summary_status"),
            rs.getString("prompt_version"),
            rs.getString("summary_fallback_type"),
            rs.getString("failure_reason"),
            rs.getString("failure_detail"),
            rs.getInt("source_article_count"),
            rs.getInt("used_article_count")
          )
        )
    );
  }

  public List<SubIssueRow> findSubIssues(
    Collection<UUID> issueIds,
    String promptVersion
  ) {
    if (issueIds.isEmpty()) {
      return List.of();
    }

    String sql = """
      SELECT
        child_issues.id,
        child_issues.parent_id AS issue_id,
        child_issues.title_ko,
        child_issues.first_detected_at,
        child_issues.last_detected_at,
        CASE
          WHEN issue_summaries.status = 'READY'
          THEN issue_summaries.summary_ko
        END AS summary_ko,
        CASE
          WHEN issue_summaries.status = 'READY'
          THEN issue_summaries.background_ko
        END AS background_ko,
        CASE
          WHEN issue_summaries.status = 'READY'
          THEN issue_summaries.keywords::text
        END AS summary_keywords,
        child_issues.hot_score,
        COALESCE(issue_summaries.status, 'PENDING') AS summary_status,
        issue_summaries.prompt_version,
        COALESCE(issue_summaries.fallback_type, 'NORMAL') AS summary_fallback_type,
        issue_summaries.failure_reason,
        issue_summaries.failure_detail,
        (
          SELECT COUNT(*)
          FROM issue_articles
          WHERE issue_articles.issue_id = child_issues.id
        ) AS source_article_count,
        (
          SELECT COUNT(*)
          FROM issue_summary_articles
          WHERE issue_summary_articles.issue_id = child_issues.id
        ) AS used_article_count
      FROM issues child_issues
      LEFT JOIN issue_summaries
        ON issue_summaries.issue_id = child_issues.id
      WHERE child_issues.parent_id IN (:issueIds)
        AND child_issues.issue_type = 'SUB'
      ORDER BY child_issues.parent_id, child_issues.hot_score DESC
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("issueIds", issueIds)
        .addValue("promptVersion", promptVersion),
      (rs, rowNum) -> new SubIssueRow(
        rs.getObject("id", UUID.class),
        rs.getObject("issue_id", UUID.class),
        rs.getString(COLUMN_TITLE_KO),
        getOffsetDateTime(rs, "first_detected_at"),
        getOffsetDateTime(rs, "last_detected_at"),
        rs.getString(COLUMN_SUMMARY_KO),
        rs.getString(COLUMN_BACKGROUND_KO),
        readStringList(rs, "summary_keywords"),
        rs.getBigDecimal(COLUMN_HOT_SCORE),
        rs.getString("summary_status"),
        rs.getString("prompt_version"),
        rs.getString("summary_fallback_type"),
        rs.getString("failure_reason"),
        rs.getString("failure_detail"),
        rs.getInt("source_article_count"),
        rs.getInt("used_article_count")
      )
    );
  }

  public List<IssueSummaryCandidateRow> findDisplayIssueSummaryCandidates(
    long pipelineRunId,
    int rootLimitPerCountry
  ) {
    String sql = """
      WITH display_roots AS (
        SELECT
          issues.id,
          issues.issue_type,
          issues.title_ko,
          pipeline_run_top_issues.country_id AS representative_country_id,
          COALESCE(pipeline_run_top_issues.hot_score, issues.hot_score) AS hot_score,
          pipeline_run_top_issues.rank AS country_rank
        FROM pipeline_run_top_issues
        JOIN issues ON issues.id = pipeline_run_top_issues.issue_id
        WHERE pipeline_run_top_issues.pipeline_run_id = :pipelineRunId
          AND issues.issue_type = 'ROOT'
          AND pipeline_run_top_issues.rank <= :rootLimitPerCountry
      ),
      summary_candidates AS (
        SELECT
          id,
          issue_type,
          title_ko,
          representative_country_id,
          country_rank,
          0 AS issue_type_rank,
          hot_score
        FROM display_roots
        UNION ALL
        SELECT
          child_issues.id,
          child_issues.issue_type,
          child_issues.title_ko,
          display_roots.representative_country_id,
          display_roots.country_rank,
          1 AS issue_type_rank,
          child_issues.hot_score
        FROM issues child_issues
        JOIN display_roots ON display_roots.id = child_issues.parent_id
        WHERE child_issues.issue_type = 'SUB'
      )
      SELECT id, issue_type, title_ko
      FROM summary_candidates
      ORDER BY
        representative_country_id NULLS LAST,
        country_rank,
        issue_type_rank,
        hot_score DESC
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_PIPELINE_RUN_ID, pipelineRunId)
        .addValue("rootLimitPerCountry", rootLimitPerCountry),
      (rs, rowNum) -> new IssueSummaryCandidateRow(
        rs.getObject("id", UUID.class),
        rs.getString("issue_type"),
        rs.getString(COLUMN_TITLE_KO)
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
        articles.original_title,
        articles.translated_title_ko,
        articles.original_language,
        COALESCE(articles.title_translation_status, 'PENDING') AS title_translation_status,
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
        issue_summary_articles.issue_id AS child_issue_id,
        articles.id,
        articles.original_title,
        articles.translated_title_ko,
        articles.original_language,
        COALESCE(articles.title_translation_status, 'PENDING') AS title_translation_status,
        articles.url,
        news_sources.name AS source_name,
        articles.published_at
      FROM issue_summary_articles
      JOIN articles ON articles.id = issue_summary_articles.article_id
      JOIN news_sources ON news_sources.id = articles.source_id
      WHERE issue_summary_articles.issue_id IN (:subIssueIds)
      ORDER BY issue_summary_articles.issue_id,
        issue_summary_articles.source_rank
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("subIssueIds", subIssueIds),
      (rs, rowNum) -> new SubIssueArticleRow(
        rs.getObject("child_issue_id", UUID.class),
        toArticleRow(rs)
      )
    );
  }

  public List<IssueCountryRow> findIssueCountries(
    Collection<UUID> issueIds,
    long excludedCountryId
  ) {
    if (issueIds.isEmpty()) {
      return List.of();
    }

    String sql = """
      SELECT
        issue_countries.issue_id,
        countries.iso3 AS country_code,
        countries.name_ko AS country_name,
        issue_countries.role,
        issue_countries.score,
        issue_countries.evidence_article_count,
        issue_countries.source_count,
        issue_countries.evidence_type,
        issue_countries.reason
      FROM issue_countries
      JOIN countries ON countries.id = issue_countries.country_id
      WHERE issue_countries.issue_id IN (:issueIds)
        AND issue_countries.country_id <> :excludedCountryId
      ORDER BY
        issue_countries.issue_id,
        CASE issue_countries.role
          WHEN 'PRIMARY' THEN 0
          WHEN 'AFFECTED' THEN 1
          ELSE 2
        END,
        issue_countries.score DESC
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("issueIds", issueIds)
        .addValue("excludedCountryId", excludedCountryId),
      (rs, rowNum) -> new IssueCountryRow(
        rs.getObject("issue_id", UUID.class),
        rs.getString("country_code"),
        rs.getString("country_name"),
        rs.getString("role"),
        rs.getBigDecimal("score"),
        rs.getInt("evidence_article_count"),
        rs.getInt("source_count"),
        rs.getString("evidence_type"),
        rs.getString("reason")
      )
    );
  }

  public List<IssueCountryArticleRow> findIssueCountryArticles(
    Collection<UUID> issueIds
  ) {
    if (issueIds.isEmpty()) {
      return List.of();
    }

    String sql = """
      WITH relation_articles AS (
        SELECT
          issue_countries.issue_id,
          countries.iso3 AS country_code,
          articles.id,
          articles.original_title,
          articles.translated_title_ko,
          articles.original_language,
          COALESCE(articles.title_translation_status, 'PENDING') AS title_translation_status,
          articles.url,
          news_sources.name AS source_name,
          articles.published_at,
          COALESCE(article_countries.score, issue_countries.score) AS country_score,
          COALESCE(issue_summary_articles.source_rank, 9999) AS source_rank,
          0 AS evidence_priority
        FROM issue_country_articles
        JOIN issue_countries
          ON issue_countries.issue_id = issue_country_articles.issue_id
         AND issue_countries.country_id = issue_country_articles.country_id
        JOIN countries ON countries.id = issue_country_articles.country_id
        JOIN articles ON articles.id = issue_country_articles.article_id
        JOIN news_sources ON news_sources.id = articles.source_id
        LEFT JOIN issue_summary_articles
          ON issue_summary_articles.issue_id = issue_country_articles.issue_id
         AND issue_summary_articles.article_id = issue_country_articles.article_id
        LEFT JOIN article_countries
          ON article_countries.article_id = issue_country_articles.article_id
         AND article_countries.country_id = issue_country_articles.country_id
        WHERE issue_country_articles.issue_id IN (:issueIds)

        UNION ALL

        SELECT
          issue_countries.issue_id,
          countries.iso3 AS country_code,
          articles.id,
          articles.original_title,
          articles.translated_title_ko,
          articles.original_language,
          COALESCE(articles.title_translation_status, 'PENDING') AS title_translation_status,
          articles.url,
          news_sources.name AS source_name,
          articles.published_at,
          article_countries.score AS country_score,
          issue_summary_articles.source_rank,
          1 AS evidence_priority
        FROM issue_countries
        JOIN countries ON countries.id = issue_countries.country_id
        JOIN issue_summary_articles
          ON issue_summary_articles.issue_id = issue_countries.issue_id
        JOIN article_countries
          ON article_countries.article_id = issue_summary_articles.article_id
         AND article_countries.country_id = issue_countries.country_id
        JOIN articles ON articles.id = issue_summary_articles.article_id
        JOIN news_sources ON news_sources.id = articles.source_id
        WHERE issue_countries.issue_id IN (:issueIds)
          AND issue_countries.evidence_type <> 'INFERRED'
          AND NOT EXISTS (
            SELECT 1
            FROM issue_country_articles
            WHERE issue_country_articles.issue_id = issue_countries.issue_id
              AND issue_country_articles.country_id = issue_countries.country_id
          )
      ),
      ranked_articles AS (
        SELECT
          relation_articles.*,
          ROW_NUMBER() OVER (
            PARTITION BY issue_id, country_code, id
            ORDER BY
              evidence_priority,
              country_score DESC,
              source_rank,
              published_at DESC NULLS LAST
          ) AS article_rank
        FROM relation_articles
      )
      SELECT
        issue_id,
        country_code,
        id,
        original_title,
        translated_title_ko,
        original_language,
        title_translation_status,
        url,
        source_name,
        published_at
      FROM ranked_articles
      WHERE article_rank = 1
      ORDER BY
        issue_id,
        country_code,
        evidence_priority,
        country_score DESC,
        source_rank,
        published_at DESC NULLS LAST
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("issueIds", issueIds),
      (rs, rowNum) -> new IssueCountryArticleRow(
        rs.getObject("issue_id", UUID.class),
        rs.getString("country_code"),
        toArticleRow(rs)
      )
    );
  }

  public void updateIssueCountryReason(
    UUID issueId,
    String countryCode,
    String reason
  ) {
    String sql = """
      UPDATE issue_countries
      SET reason = :reason,
          updated_at = NOW()
      FROM countries
      WHERE countries.id = issue_countries.country_id
        AND issue_countries.issue_id = :issueId
        AND countries.iso3 = :countryCode
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("countryCode", countryCode)
        .addValue("reason", reason)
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
        (rs, rowNum) -> toPipelineRunRow(rs)
      )
      .stream()
      .findFirst();
  }

  private PipelineRunRow toPipelineRunRow(ResultSet rs) throws SQLException {
    return new PipelineRunRow(rs.getLong("id"), getOffsetDateTime(rs, "run_at"));
  }

  public Optional<IssueSummaryTargetRow> findIssueSummaryTarget(UUID issueId) {
    String sql = """
      SELECT
        issues.id,
        issues.issue_type,
        issues.title_ko,
        issues.article_count,
        issues.hot_score,
        countries.iso3 AS country_code,
        countries.name_ko AS country_name
      FROM issues
      LEFT JOIN countries ON countries.id = issues.representative_country_id
      WHERE issues.id = :issueId
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of(PARAM_ISSUE_ID, issueId),
        (rs, rowNum) -> new IssueSummaryTargetRow(
          rs.getObject("id", UUID.class),
          rs.getString("issue_type"),
          rs.getString(COLUMN_TITLE_KO),
          rs.getInt("article_count"),
          rs.getBigDecimal(COLUMN_HOT_SCORE),
          rs.getString("country_code"),
          rs.getString("country_name")
        )
      )
      .stream()
      .findFirst();
  }

  public List<String> findIssueKeywords(UUID issueId) {
    String sql = """
      SELECT COALESCE(topics.name_ko, topics.name_en) AS keyword
      FROM issue_topics
      JOIN topics ON topics.id = issue_topics.topic_id
      WHERE issue_topics.issue_id = :issueId
      ORDER BY issue_topics.score DESC, topics.sort_order, topics.name_ko
      LIMIT 12
      """;

    return jdbcTemplate.query(
      sql,
      Map.of(PARAM_ISSUE_ID, issueId),
      (rs, rowNum) -> rs.getString("keyword")
    );
  }

  public Optional<UUID> findParentIssueId(UUID issueId) {
    String sql = """
      SELECT parent_id
      FROM issues
      WHERE id = :issueId
        AND parent_id IS NOT NULL
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of(PARAM_ISSUE_ID, issueId),
        (rs, rowNum) -> rs.getObject("parent_id", UUID.class)
      )
      .stream()
      .findFirst();
  }

  public List<IssueSummarySourceArticleRow> findIssueSummarySourceArticles(
    UUID issueId,
    int limit
  ) {
    String sql = """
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
        NULL::double precision AS cluster_score,
        CASE
          WHEN articles.embedding IS NOT NULL AND issues.embedding IS NOT NULL
            THEN 1 - (articles.embedding <=> issues.embedding)
          ELSE NULL
        END AS vector_similarity
      FROM issue_summary_articles
      JOIN articles ON articles.id = issue_summary_articles.article_id
      JOIN issues ON issues.id = issue_summary_articles.issue_id
      JOIN news_sources ON news_sources.id = articles.source_id
      WHERE issue_summary_articles.issue_id = :issueId
      ORDER BY issue_summary_articles.source_rank
      LIMIT :limit
      OFFSET :offset
      """;

    return findSummarySourceArticles(sql, issueId, limit);
  }

  public List<UUID> findIssueSummaryArticleIds(UUID issueId, int limit) {
    String sql = """
      SELECT issue_summary_articles.article_id
      FROM issue_summary_articles
      WHERE issue_summary_articles.issue_id = :issueId
      ORDER BY issue_summary_articles.source_rank
      LIMIT :limit
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("limit", limit),
      (rs, rowNum) -> rs.getObject("article_id", UUID.class)
    );
  }

  public List<IssueSummarySourceArticleRow> findIssueClusterArticles(
    UUID issueId,
    int limit
  ) {
    String sql = """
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
        issue_articles.cluster_score,
        CASE
          WHEN articles.embedding IS NOT NULL AND issues.embedding IS NOT NULL
            THEN 1 - (articles.embedding <=> issues.embedding)
          ELSE NULL
        END AS vector_similarity
      FROM issue_articles
      JOIN articles ON articles.id = issue_articles.article_id
      JOIN issues ON issues.id = issue_articles.issue_id
      JOIN news_sources ON news_sources.id = articles.source_id
      WHERE issue_articles.issue_id = :issueId
      ORDER BY issue_articles.cluster_score DESC, articles.published_at DESC NULLS LAST
      LIMIT :limit
      OFFSET :offset
      """;

    return findSummarySourceArticles(sql, issueId, limit);
  }

  public List<IssueSummarySourceArticleRow> findCurrentIssueSummarySourceArticles(
    UUID issueId,
    int limit
  ) {
    List<IssueSummarySourceArticleRow> clusterArticles =
      findIssueClusterArticles(issueId, limit);
    if (!clusterArticles.isEmpty()) {
      return expandIssueSummarySourceArticles(issueId, clusterArticles);
    }

    return expandIssueSummarySourceArticles(
      issueId,
      findIssueSummarySourceArticles(issueId, limit)
    );
  }

  public Optional<IssueSummaryStateRow> findIssueSummaryState(UUID issueId) {
    String sql = """
      SELECT
        status,
        summary_ko,
        background_ko,
        prompt_version,
        source_article_ids_hash,
        COALESCE(fallback_type, 'NORMAL') AS fallback_type,
        failure_reason,
        updated_at
      FROM issue_summaries
      WHERE issue_id = :issueId
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of(PARAM_ISSUE_ID, issueId),
        (rs, rowNum) -> new IssueSummaryStateRow(
          rs.getString("status"),
          hasText(rs.getString(COLUMN_SUMMARY_KO)),
          hasText(rs.getString(COLUMN_BACKGROUND_KO)),
          rs.getString("prompt_version"),
          rs.getString("source_article_ids_hash"),
          rs.getString("fallback_type"),
          rs.getString("failure_reason"),
          getOffsetDateTime(rs, "updated_at")
        )
      )
      .stream()
      .findFirst();
  }

  public Optional<IssueSummaryDetailRow> findIssueSummaryDetail(UUID issueId) {
    String sql = """
      SELECT
        issues.id,
        issues.issue_type,
        issue_summaries.summary_ko,
        issue_summaries.background_ko,
        issue_summaries.keywords::text AS summary_keywords,
        COALESCE(issue_summaries.status, 'PENDING') AS status,
        issue_summaries.prompt_version,
        issue_summaries.model,
        COALESCE(issue_summaries.fallback_type, 'NORMAL') AS fallback_type,
        issue_summaries.failure_reason,
        issue_summaries.failure_detail,
        (
          SELECT COUNT(*)
          FROM issue_articles
          WHERE issue_articles.issue_id = issues.id
        ) AS source_article_count,
        (
          SELECT COUNT(*)
          FROM issue_summary_articles
          WHERE issue_summary_articles.issue_id = issues.id
        ) AS used_article_count
      FROM issues
      LEFT JOIN issue_summaries ON issue_summaries.issue_id = issues.id
      WHERE issues.id = :issueId
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of(PARAM_ISSUE_ID, issueId),
        (rs, rowNum) -> new IssueSummaryDetailRow(
          rs.getObject("id", UUID.class),
          rs.getString("issue_type"),
          rs.getString(COLUMN_SUMMARY_KO),
          rs.getString(COLUMN_BACKGROUND_KO),
          readStringList(rs, "summary_keywords"),
          rs.getString("status"),
          rs.getString("prompt_version"),
          rs.getString("model"),
          rs.getString("fallback_type"),
          rs.getString("failure_reason"),
          rs.getString("failure_detail"),
          rs.getInt("source_article_count"),
          rs.getInt("used_article_count")
        )
      )
      .stream()
      .findFirst();
  }

  public boolean existsIssueArticleChangedAfter(
    UUID issueId,
    OffsetDateTime changedAfter
  ) {
    if (changedAfter == null) {
      return false;
    }

    String sql = """
      SELECT EXISTS (
        SELECT 1
        FROM issue_articles
        JOIN articles ON articles.id = issue_articles.article_id
        WHERE issue_articles.issue_id = :issueId
          AND (
            articles.published_at > :changedAfter
            OR articles.collected_at > :changedAfter
            OR articles.updated_at > :changedAfter
            OR issue_articles.created_at > :changedAfter
          )
      )
      """;

    Boolean exists = jdbcTemplate.queryForObject(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("changedAfter", changedAfter),
      Boolean.class
    );

    return Boolean.TRUE.equals(exists);
  }

  public void upsertIssueSummary(
    UUID issueId,
    String summary,
    String background,
    String promptVersion,
    String model,
    String sourceArticleIdsHash,
    String fallbackType,
    List<String> keywords
  ) {
    String sql = """
      INSERT INTO issue_summaries (
        issue_id,
        summary_ko,
        background_ko,
        keywords,
        prompt_version,
        model,
        fallback_type,
        source_article_ids_hash,
        failure_reason,
        failure_detail,
        status,
        created_at,
        updated_at
      )
      VALUES (
        :issueId,
        :summary,
        :background,
        CAST(:keywords AS jsonb),
        :promptVersion,
        :model,
        :fallbackType,
        :sourceArticleIdsHash,
        NULL,
        NULL,
        'READY',
        NOW(),
        NOW()
      )
      ON CONFLICT (issue_id) DO UPDATE
      SET
        summary_ko = EXCLUDED.summary_ko,
        background_ko = EXCLUDED.background_ko,
        keywords = EXCLUDED.keywords,
        prompt_version = EXCLUDED.prompt_version,
        model = EXCLUDED.model,
        fallback_type = EXCLUDED.fallback_type,
        source_article_ids_hash = EXCLUDED.source_article_ids_hash,
        failure_reason = NULL,
        failure_detail = NULL,
        status = EXCLUDED.status,
        updated_at = NOW()
      WHERE issue_summaries.status <> 'READY'
         OR issue_summaries.summary_ko IS NULL
         OR issue_summaries.background_ko IS NULL
         OR issue_summaries.keywords IS DISTINCT FROM EXCLUDED.keywords
         OR issue_summaries.prompt_version IS DISTINCT FROM EXCLUDED.prompt_version
         OR issue_summaries.fallback_type IS DISTINCT FROM EXCLUDED.fallback_type
         OR issue_summaries.source_article_ids_hash IS DISTINCT FROM EXCLUDED.source_article_ids_hash
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("summary", summary)
        .addValue("background", background)
        .addValue("keywords", toKeywordsJson(keywords))
        .addValue("promptVersion", promptVersion)
        .addValue("model", model)
        .addValue("fallbackType", fallbackType)
        .addValue("sourceArticleIdsHash", sourceArticleIdsHash)
    );
  }

  public void upsertIssueSummary(
    UUID issueId,
    String summary,
    String background,
    String promptVersion,
    String model,
    String sourceArticleIdsHash
  ) {
    upsertIssueSummary(
      issueId,
      summary,
      background,
      promptVersion,
      model,
      sourceArticleIdsHash,
      "NORMAL",
      List.of()
    );
  }

  public void replaceIssueSummaryArticles(
    UUID issueId,
    List<UUID> articleIds
  ) {
    String deleteSql = """
      DELETE FROM issue_summary_articles
      WHERE issue_id = :issueId
      """;

    jdbcTemplate.update(deleteSql, Map.of(PARAM_ISSUE_ID, issueId));

    if (articleIds.isEmpty()) {
      return;
    }

    String insertSql = """
      INSERT INTO issue_summary_articles (
        issue_id,
        article_id,
        source_rank,
        created_at
      )
      VALUES (
        :issueId,
        :articleId,
        :sourceRank,
        NOW()
      )
      """;

    for (int index = 0; index < articleIds.size(); index++) {
      jdbcTemplate.update(
        insertSql,
        new MapSqlParameterSource()
          .addValue(PARAM_ISSUE_ID, issueId)
          .addValue("articleId", articleIds.get(index))
          .addValue("sourceRank", index + 1)
      );
    }
  }

  public void markIssueSummaryFailed(
    UUID issueId,
    String failureReason,
    String failureDetail
  ) {
    String sql = """
      INSERT INTO issue_summaries (
        issue_id,
        status,
        failure_reason,
        failure_detail,
        created_at,
        updated_at
      )
      VALUES (
        :issueId,
        'FAILED',
        :failureReason,
        :failureDetail,
        NOW(),
        NOW()
      )
      ON CONFLICT (issue_id) DO UPDATE
      SET
        status = 'FAILED',
        failure_reason = :failureReason,
        failure_detail = :failureDetail,
        updated_at = NOW()
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue(PARAM_ISSUE_ID, issueId)
        .addValue("failureReason", failureReason)
        .addValue("failureDetail", failureDetail)
    );
  }

  private List<IssueSummarySourceArticleRow> findSummarySourceArticles(
    String sql,
    UUID issueId,
    int limit
  ) {
    List<IssueSummarySourceArticleRow> rows = new java.util.ArrayList<>();
    int offset = 0;
    while (rows.size() < limit) {
      int currentLimit = Math.min(
        SUMMARY_SOURCE_ARTICLE_PAGE_SIZE,
        limit - rows.size()
      );
      List<IssueSummarySourceArticleRow> page = jdbcTemplate.query(
        sql,
        new MapSqlParameterSource()
          .addValue(PARAM_ISSUE_ID, issueId)
          .addValue("limit", currentLimit)
          .addValue("offset", offset),
        (rs, rowNum) -> new IssueSummarySourceArticleRow(
          rs.getObject("id", UUID.class),
          rs.getString("title"),
          rs.getString("content"),
          rs.getString("url"),
          rs.getString("source_name"),
          getOffsetDateTime(rs, "published_at"),
          rs.getString("original_language"),
          rs.getString("category"),
          rs.getBigDecimal("cluster_score"),
          rs.getBigDecimal("vector_similarity")
        )
      );
      if (page.isEmpty()) {
        break;
      }
      rows.addAll(page);
      if (page.size() < currentLimit) {
        break;
      }
      offset += page.size();
    }
    return rows;
  }

  private List<IssueSummarySourceArticleRow> expandIssueSummarySourceArticles(
    UUID issueId,
    List<IssueSummarySourceArticleRow> sourceArticles
  ) {
    if (!vectorExpansionEnabled || vectorExpansionLimit <= 0) {
      return sourceArticles;
    }
    if (!vectorExpansionIncludeSubIssues && isSubIssue(issueId)) {
      return sourceArticles;
    }

    List<IssueSummarySourceArticleRow> expansionArticles =
      findIssueVectorExpansionArticles(issueId, sourceArticles);
    if (expansionArticles.isEmpty()) {
      return sourceArticles;
    }

    LinkedHashMap<UUID, IssueSummarySourceArticleRow> mergedArticles =
      new LinkedHashMap<>();
    for (IssueSummarySourceArticleRow article : sourceArticles) {
      mergedArticles.putIfAbsent(article.id(), article);
    }
    for (IssueSummarySourceArticleRow article : expansionArticles) {
      mergedArticles.putIfAbsent(article.id(), article);
    }
    return List.copyOf(mergedArticles.values());
  }

  private List<IssueSummarySourceArticleRow> findIssueVectorExpansionArticles(
    UUID issueId,
    List<IssueSummarySourceArticleRow> sourceArticles
  ) {
    List<UUID> excludedArticleIds = sourceArticles
      .stream()
      .map(IssueSummarySourceArticleRow::id)
      .toList();
    boolean hasExcludedArticles = !excludedArticleIds.isEmpty();
    String excludedClause = hasExcludedArticles
      ? "AND articles.id NOT IN (:excludedArticleIds)"
      : "";
    String sql = """
      WITH issue_vector AS (
        SELECT
          issues.embedding,
          issues.representative_country_id,
          CASE countries.iso3
            WHEN 'KOR' THEN 'ko'
            WHEN 'JPN' THEN 'ja'
            WHEN 'USA' THEN 'en'
            WHEN 'SAU' THEN 'ar'
            ELSE NULL
          END AS representative_language_code
        FROM issues
        LEFT JOIN countries ON countries.id = issues.representative_country_id
        WHERE issues.id = :issueId
          AND issues.embedding IS NOT NULL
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
        0::double precision AS cluster_score,
        1 - (articles.embedding <=> issue_vector.embedding) AS vector_similarity
      FROM articles
      CROSS JOIN issue_vector
      JOIN news_sources ON news_sources.id = articles.source_id
      WHERE articles.embedding IS NOT NULL
        AND articles.published_at >= NOW() - (:lookbackDays * INTERVAL '1 day')
        AND NULLIF(BTRIM(articles.original_title), '') IS NOT NULL
        AND (
          issue_vector.representative_country_id IS NULL
          OR EXISTS (
            SELECT 1
            FROM article_countries
            WHERE article_countries.article_id = articles.id
              AND article_countries.country_id = issue_vector.representative_country_id
          )
          OR (
            issue_vector.representative_language_code IS NOT NULL
            AND articles.original_language = issue_vector.representative_language_code
          )
        )
      """ +
      excludedClause +
      """
      ORDER BY articles.embedding <=> issue_vector.embedding
      LIMIT :limit
      """;

    MapSqlParameterSource params = new MapSqlParameterSource()
      .addValue(PARAM_ISSUE_ID, issueId)
      .addValue("lookbackDays", Math.max(1, vectorExpansionLookbackDays))
      .addValue("limit", vectorExpansionLimit);
    if (hasExcludedArticles) {
      params.addValue("excludedArticleIds", excludedArticleIds);
    }

    applyHnswEfSearch();

    return jdbcTemplate.query(
      sql,
      params,
      (rs, rowNum) -> new IssueSummarySourceArticleRow(
        rs.getObject("id", UUID.class),
        rs.getString("title"),
        rs.getString("content"),
        rs.getString("url"),
        rs.getString("source_name"),
        getOffsetDateTime(rs, "published_at"),
        rs.getString("original_language"),
        rs.getString("category"),
        rs.getBigDecimal("cluster_score"),
        rs.getBigDecimal("vector_similarity")
      )
    );
  }

  private boolean isSubIssue(UUID issueId) {
    String sql = "SELECT issue_type FROM issues WHERE id = :issueId";
    String issueType = jdbcTemplate.queryForObject(
      sql,
      new MapSqlParameterSource(PARAM_ISSUE_ID, issueId),
      String.class
    );
    return "SUB".equalsIgnoreCase(issueType);
  }

  private void applyHnswEfSearch() {
    if (vectorExpansionHnswEfSearch <= 0) {
      return;
    }

    jdbcTemplate.queryForObject(
      "SELECT set_config('hnsw.ef_search', CAST(:efSearch AS text), true)",
      new MapSqlParameterSource(
        "efSearch",
        Math.max(1, vectorExpansionHnswEfSearch)
      ),
      String.class
    );
  }

  private static boolean hasText(String value) {
    return value != null && !value.isBlank();
  }

  private ArticleRow toArticleRow(ResultSet rs) throws SQLException {
    return new ArticleRow(
      rs.getObject("id", UUID.class),
      rs.getString("original_title"),
      rs.getString("translated_title_ko"),
      rs.getString("original_language"),
      rs.getString("title_translation_status"),
      rs.getString("url"),
      rs.getString("source_name"),
      getOffsetDateTime(rs, "published_at")
    );
  }

  private List<String> readStringList(ResultSet rs, String columnName)
    throws SQLException {
    String json = rs.getString(columnName);
    if (json == null || json.isBlank()) {
      return List.of();
    }

    try {
      List<String> values = OBJECT_MAPPER.readValue(json, STRING_LIST_TYPE);
      return values
        .stream()
        .filter(value -> value != null && !value.isBlank())
        .map(String::trim)
        .distinct()
        .limit(7)
        .toList();
    } catch (JsonProcessingException exception) {
      return List.of();
    }
  }

  private String toKeywordsJson(List<String> keywords) {
    List<String> normalized = keywords == null
      ? List.of()
      : keywords
        .stream()
        .filter(value -> value != null && !value.isBlank())
        .map(String::trim)
        .distinct()
        .limit(7)
        .toList();
    try {
      return OBJECT_MAPPER.writeValueAsString(normalized);
    } catch (JsonProcessingException exception) {
      return "[]";
    }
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

  public record ActiveCountryRow(
    String countryCode,
    String iso2,
    String name,
    String nameEn
  ) {}

  public record PipelineRunRow(long id, OffsetDateTime runAt) {}

  public record IssueOverviewRow(
    String countryCode,
    PipelineRunRow pipelineRun,
    IssueRow issue
  ) {}

  public record IssueRow(
    UUID id,
    String title,
    OffsetDateTime firstDetectedAt,
    OffsetDateTime lastDetectedAt,
    String summary,
    String background,
    List<String> keywords,
    BigDecimal hotScore,
    String summaryStatus,
    String promptVersion,
    String summaryFallbackType,
    String failureReason,
    String failureDetail,
    int sourceArticleCount,
    int usedArticleCount
  ) {
    public IssueRow(
      UUID id,
      String title,
      String summary,
      String background,
      BigDecimal hotScore,
      String summaryStatus,
      String promptVersion,
      String failureReason,
      String failureDetail,
      int sourceArticleCount,
      int usedArticleCount
    ) {
      this(
        id,
        title,
        null,
        null,
        summary,
        background,
        List.of(),
        hotScore,
        summaryStatus,
        promptVersion,
        "NORMAL",
        failureReason,
        failureDetail,
        sourceArticleCount,
        usedArticleCount
      );
    }

    public IssueRow(
      UUID id,
      String title,
      String summary,
      String background,
      BigDecimal hotScore,
      String summaryStatus,
      String promptVersion,
      String summaryFallbackType,
      String failureReason,
      String failureDetail,
      int sourceArticleCount,
      int usedArticleCount
    ) {
      this(
        id,
        title,
        null,
        null,
        summary,
        background,
        List.of(),
        hotScore,
        summaryStatus,
        promptVersion,
        summaryFallbackType,
        failureReason,
        failureDetail,
        sourceArticleCount,
        usedArticleCount
      );
    }

    public IssueRow(
      UUID id,
      String title,
      OffsetDateTime firstDetectedAt,
      OffsetDateTime lastDetectedAt,
      String summary,
      String background,
      List<String> keywords,
      BigDecimal hotScore,
      String summaryStatus,
      String promptVersion,
      String failureReason,
      String failureDetail,
      int sourceArticleCount,
      int usedArticleCount
    ) {
      this(
        id,
        title,
        firstDetectedAt,
        lastDetectedAt,
        summary,
        background,
        keywords,
        hotScore,
        summaryStatus,
        promptVersion,
        "NORMAL",
        failureReason,
        failureDetail,
        sourceArticleCount,
        usedArticleCount
      );
    }
  }

  public record SubIssueRow(
    UUID id,
    UUID issueId,
    String title,
    OffsetDateTime firstDetectedAt,
    OffsetDateTime lastDetectedAt,
    String summary,
    String background,
    List<String> keywords,
    BigDecimal hotScore,
    String summaryStatus,
    String promptVersion,
    String summaryFallbackType,
    String failureReason,
    String failureDetail,
    int sourceArticleCount,
    int usedArticleCount
  ) {
    public SubIssueRow(
      UUID id,
      UUID issueId,
      String title,
      String summary,
      String background,
      BigDecimal hotScore,
      String summaryStatus,
      String promptVersion,
      String failureReason,
      String failureDetail,
      int sourceArticleCount,
      int usedArticleCount
    ) {
      this(
        id,
        issueId,
        title,
        null,
        null,
        summary,
        background,
        List.of(),
        hotScore,
        summaryStatus,
        promptVersion,
        "NORMAL",
        failureReason,
        failureDetail,
        sourceArticleCount,
        usedArticleCount
      );
    }

    public SubIssueRow(
      UUID id,
      UUID issueId,
      String title,
      String summary,
      String background,
      BigDecimal hotScore,
      String summaryStatus,
      String promptVersion,
      String summaryFallbackType,
      String failureReason,
      String failureDetail,
      int sourceArticleCount,
      int usedArticleCount
    ) {
      this(
        id,
        issueId,
        title,
        null,
        null,
        summary,
        background,
        List.of(),
        hotScore,
        summaryStatus,
        promptVersion,
        summaryFallbackType,
        failureReason,
        failureDetail,
        sourceArticleCount,
        usedArticleCount
      );
    }

    public SubIssueRow(
      UUID id,
      UUID issueId,
      String title,
      OffsetDateTime firstDetectedAt,
      OffsetDateTime lastDetectedAt,
      String summary,
      String background,
      List<String> keywords,
      BigDecimal hotScore,
      String summaryStatus,
      String promptVersion,
      String failureReason,
      String failureDetail,
      int sourceArticleCount,
      int usedArticleCount
    ) {
      this(
        id,
        issueId,
        title,
        firstDetectedAt,
        lastDetectedAt,
        summary,
        background,
        keywords,
        hotScore,
        summaryStatus,
        promptVersion,
        "NORMAL",
        failureReason,
        failureDetail,
        sourceArticleCount,
        usedArticleCount
      );
    }
  }

  public record ArticleRow(
    UUID id,
    String originalTitle,
    String translatedTitleKo,
    String originalLanguage,
    String titleTranslationStatus,
    String url,
    String sourceName,
    OffsetDateTime publishedAt
  ) {
    public ArticleRow(
      UUID id,
      String title,
      String url,
      String sourceName,
      OffsetDateTime publishedAt
    ) {
      this(id, title, null, "ko", "SKIPPED", url, sourceName, publishedAt);
    }
  }

  public record IssueArticleRow(UUID issueId, ArticleRow article) {}

  public record SubIssueArticleRow(UUID subIssueId, ArticleRow article) {}

  public record IssueCountryRow(
    UUID issueId,
    String countryCode,
    String countryName,
    String role,
    BigDecimal score,
    int evidenceArticleCount,
    int sourceCount,
    String evidenceType,
    String reason
  ) {}

  public record IssueCountryArticleRow(
    UUID issueId,
    String countryCode,
    ArticleRow article
  ) {}

  public record PerspectiveSearchCountryRow(
    String countryCode,
    String iso2,
    String name,
    String nameEn,
    String searchLang,
    String braveCountryCode
  ) {}

  public record IssueSummaryCandidateRow(
    UUID id,
    String issueType,
    String title
  ) {}

  public record IssueSummaryStateRow(
    String status,
    boolean hasSummary,
    boolean hasBackground,
    String promptVersion,
    String sourceArticleIdsHash,
    String fallbackType,
    String failureReason,
    OffsetDateTime updatedAt
  ) {
    public IssueSummaryStateRow(
      String status,
      boolean hasSummary,
      boolean hasBackground,
      String promptVersion,
      String sourceArticleIdsHash,
      String failureReason,
      OffsetDateTime updatedAt
    ) {
      this(
        status,
        hasSummary,
        hasBackground,
        promptVersion,
        sourceArticleIdsHash,
        "NORMAL",
        failureReason,
        updatedAt
      );
    }
  }

  public record IssueSummaryDetailRow(
    UUID id,
    String issueType,
    String summary,
    String background,
    List<String> keywords,
    String status,
    String promptVersion,
    String model,
    String fallbackType,
    String failureReason,
    String failureDetail,
    int sourceArticleCount,
    int usedArticleCount
  ) {}

  public record IssueSummaryTargetRow(
    UUID id,
    String issueType,
    String title,
    int articleCount,
    BigDecimal hotScore,
    String countryCode,
    String countryName
  ) {}

  public record IssueSummarySourceArticleRow(
    UUID id,
    String title,
    String content,
    String url,
    String sourceName,
    OffsetDateTime publishedAt,
    String language,
    String category,
    BigDecimal clusterScore,
    BigDecimal vectorSimilarity
  ) {}
}
