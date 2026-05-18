package zigubon.backend.global.config;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

@Configuration
public class DatabaseInitConfig {

  private static final Logger log = LoggerFactory.getLogger(DatabaseInitConfig.class);
  private static final String SCHEMA = "public";
  private static final String SEED_SQL_LOCATION =
    "db/seed/zigubon_seed_without_users.sql";
  private static final String SEED_SQL_SEPARATOR = "@@";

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
      int seededIssueCount = loadSeedDataWhenIssuesEmpty(jdbcTemplate);
      int normalizedArticleTitleCount = normalizeArticleTitleTranslationStatuses(
        jdbcTemplate
      );

      log.info(
        "Database init completed, seededIssues={}, normalizedArticleTitles={}",
        seededIssueCount,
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

  private int loadSeedDataWhenIssuesEmpty(JdbcTemplate jdbcTemplate) {
    int issueCount = countRows(jdbcTemplate, "issues");
    if (issueCount > 0) {
      log.info("Seed data loading skipped, issueCount={}", issueCount);
      return 0;
    }

    log.info(
      "Seed data loading started, issueCount={}, resource={}",
      issueCount,
      SEED_SQL_LOCATION
    );

    executeSeedSqlScript(jdbcTemplate);

    int seededIssueCount = countRows(jdbcTemplate, "issues");
    log.info("Seed data loading completed, seededIssues={}", seededIssueCount);
    return seededIssueCount;
  }

  private void executeSeedSqlScript(JdbcTemplate jdbcTemplate) {
    ClassPathResource resource = new ClassPathResource(SEED_SQL_LOCATION);
    StringBuilder statement = new StringBuilder();

    try (
      BufferedReader reader = new BufferedReader(
        new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8)
      )
    ) {
      String line;
      while ((line = reader.readLine()) != null) {
        if (SEED_SQL_SEPARATOR.equals(line.trim())) {
          executeSeedStatement(jdbcTemplate, statement);
          statement.setLength(0);
        } else {
          statement.append(line).append('\n');
        }
      }
      executeSeedStatement(jdbcTemplate, statement);
    } catch (IOException exception) {
      throw new UncheckedIOException(
        "Failed to read seed SQL resource: " + SEED_SQL_LOCATION,
        exception
      );
    }
  }

  private void executeSeedStatement(
    JdbcTemplate jdbcTemplate,
    StringBuilder statement
  ) {
    String sql = statement.toString().trim();
    if (sql.isEmpty()) {
      return;
    }
    jdbcTemplate.execute(sql);
  }

  private int countRows(JdbcTemplate jdbcTemplate, String tableName) {
    return jdbcTemplate.queryForObject(
      "SELECT COUNT(*) FROM " + tableName,
      Integer.class
    );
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
}
