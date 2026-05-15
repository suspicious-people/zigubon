package zigubon.backend.global.config;

import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

@Configuration
public class DatabaseInitConfig {

  private static final Logger log = LoggerFactory.getLogger(DatabaseInitConfig.class);
  private static final String SCHEMA = "public";
  private static final String DEVELOPMENT_NEWS_SEED =
    "db/seed/seed-news-run166.sql";
  private static final long DEVELOPMENT_NEWS_SEED_RUN_ID = 166L;
  private static final String DEVELOPMENT_NEWS_SEED_COMMENT_PREFIX =
    "-- development-seed-comment:";

  @Bean
  @ConditionalOnProperty(
    prefix = "app.database.init",
    name = "enabled",
    havingValue = "true"
  )
  public FlywayMigrationStrategy databaseInitFlywayMigrationStrategy(
    DataSource dataSource
  ) {
    return flyway -> {
      JdbcTemplate jdbcTemplate = new JdbcTemplate(dataSource);
      int tableCountBeforeMigration = countApplicationTables(jdbcTemplate);

      log.info(
        "Database init check: schema={}, tableCountBeforeMigration={}",
        SCHEMA,
        tableCountBeforeMigration
      );

      flyway.migrate();
      int normalizedArticleTitleCount = normalizeArticleTitleTranslationStatuses(
        jdbcTemplate
      );

      if (shouldLoadDevelopmentNewsSeed(jdbcTemplate)) {
        loadDevelopmentNewsSeed(dataSource);
        normalizedArticleTitleCount += normalizeArticleTitleTranslationStatuses(
          jdbcTemplate
        );
        resetSequenceToMax(jdbcTemplate, "pipeline_runs", "id");
        log.info(
          "Database init completed with development news seed loaded, normalizedArticleTitles={}",
          normalizedArticleTitleCount
        );
        return;
      }

      log.info(
        "Database init completed without development data loading, normalizedArticleTitles={}",
        normalizedArticleTitleCount
      );
    };
  }

  private int countApplicationTables(JdbcTemplate jdbcTemplate) {
    return jdbcTemplate.queryForObject(
      """
      SELECT COUNT(*)
      FROM information_schema.tables
      WHERE table_schema = ?
        AND table_type = 'BASE TABLE'
        AND table_name <> 'flyway_schema_history'
      """,
      Integer.class,
      SCHEMA
    );
  }

  private boolean shouldLoadDevelopmentNewsSeed(JdbcTemplate jdbcTemplate) {
    long articleCount = countRows(jdbcTemplate, "articles");
    long seededRunCount = jdbcTemplate.queryForObject(
      """
      SELECT COUNT(*)
      FROM pipeline_runs
      WHERE id = ?
      """,
      Long.class,
      DEVELOPMENT_NEWS_SEED_RUN_ID
    );

    log.info(
      "Development news seed check: articles={}, seededRuns={}, seedRunId={}",
      articleCount,
      seededRunCount,
      DEVELOPMENT_NEWS_SEED_RUN_ID
    );

    return articleCount == 0 && seededRunCount == 0;
  }

  private long countRows(JdbcTemplate jdbcTemplate, String tableName) {
    return jdbcTemplate.queryForObject(
      "SELECT COUNT(*) FROM " + tableName,
      Long.class
    );
  }

  private void loadDevelopmentNewsSeed(DataSource dataSource) {
    ClassPathResource seedResource = new ClassPathResource(DEVELOPMENT_NEWS_SEED);

    if (!seedResource.exists()) {
      log.warn(
        "Development news seed not found on classpath: {}",
        DEVELOPMENT_NEWS_SEED
      );
      return;
    }

    log.info("Loading development news seed: {}", DEVELOPMENT_NEWS_SEED);

    ResourceDatabasePopulator populator = new ResourceDatabasePopulator();
    populator.setSqlScriptEncoding("UTF-8");
    // Article bodies in the seed can contain lines starting with "--".
    populator.setCommentPrefixes(DEVELOPMENT_NEWS_SEED_COMMENT_PREFIX);
    populator.addScript(seedResource);
    populator.execute(dataSource);
  }

  private int normalizeArticleTitleTranslationStatuses(
    JdbcTemplate jdbcTemplate
  ) {
    return jdbcTemplate.update(
      """
      WITH article_title_translation_quality AS (
        SELECT
          id,
          COALESCE(LOWER(original_language), '') = 'ko'
            OR original_title ~ '[가-힣]' AS is_korean_original,
          NULLIF(BTRIM(translated_title_ko), '') IS NOT NULL
            AND translated_title_ko ~ '[가-힣]'
            AND translated_title_ko !~ '[ぁ-ゟ゠-ヿ؀-ۿ]'
            AND (
              cjk_non_abbreviation_count < 4
              OR cjk_non_abbreviation_count * 4 < GREATEST(compact_title_length, 1)
            ) AS has_valid_translation
        FROM (
          SELECT
            id,
            original_language,
            original_title,
            translated_title_ko,
            LENGTH(
              REGEXP_REPLACE(
                REGEXP_REPLACE(COALESCE(translated_title_ko, ''), '[^一-龯]', '', 'g'),
                '[美中日北]',
                '',
                'g'
              )
            ) AS cjk_non_abbreviation_count,
            LENGTH(
              REGEXP_REPLACE(COALESCE(translated_title_ko, ''), '[[:space:]]+', '', 'g')
            ) AS compact_title_length
          FROM articles
        ) AS article_title_features
      ),
      normalized_article_titles AS (
        SELECT
          id,
          CASE
            WHEN is_korean_original THEN 'SKIPPED'
            WHEN has_valid_translation THEN 'COMPLETED'
            ELSE NULL
          END AS normalized_status
        FROM article_title_translation_quality
        WHERE is_korean_original OR has_valid_translation
      )
      UPDATE articles
      SET
        title_translation_status = normalized_article_titles.normalized_status,
        title_translation_failure_reason = NULL,
        title_translation_failure_detail = NULL,
        title_translation_updated_at = COALESCE(
          articles.title_translation_updated_at,
          articles.updated_at,
          NOW()
        )
      FROM normalized_article_titles
      WHERE articles.id = normalized_article_titles.id
        AND normalized_article_titles.normalized_status IS NOT NULL
        AND (
          articles.title_translation_status IS DISTINCT FROM normalized_article_titles.normalized_status
          OR articles.title_translation_failure_reason IS NOT NULL
          OR articles.title_translation_failure_detail IS NOT NULL
          OR articles.title_translation_updated_at IS NULL
        )
      """
    );
  }

  private void resetSequenceToMax(
    JdbcTemplate jdbcTemplate,
    String tableName,
    String columnName
  ) {
    jdbcTemplate.execute(
      """
      SELECT setval(
          pg_get_serial_sequence('%s', '%s'),
          COALESCE((SELECT MAX(%s) FROM %s), 1),
          TRUE
      )
      """.formatted(tableName, columnName, columnName, tableName)
    );
  }
}
