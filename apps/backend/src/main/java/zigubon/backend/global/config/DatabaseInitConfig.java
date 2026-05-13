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
    "db/seed/seed-news-runs120-121.sql";
  private static final String DEVELOPMENT_NEWS_SEED_RUN_IDS = "120, 121";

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

      if (shouldLoadDevelopmentNewsSeed(jdbcTemplate)) {
        loadDevelopmentNewsSeed(dataSource);
        resetSequenceToMax(jdbcTemplate, "pipeline_runs", "id");
        log.info("Database init completed with development news seed loaded");
        return;
      }

      log.info("Database init completed without development data loading");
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
      WHERE id IN (120, 121)
      """,
      Long.class
    );

    log.info(
      "Development news seed check: articles={}, seededRuns={}, seedRunIds={}",
      articleCount,
      seededRunCount,
      DEVELOPMENT_NEWS_SEED_RUN_IDS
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
    populator.addScript(seedResource);
    populator.execute(dataSource);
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
