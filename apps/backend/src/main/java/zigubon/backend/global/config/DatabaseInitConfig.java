package zigubon.backend.global.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.util.StreamUtils;

@Configuration
public class DatabaseInitConfig {

  private static final Logger log = LoggerFactory.getLogger(DatabaseInitConfig.class);
  private static final String SCHEMA = "public";
  private static final String SEED_SCRIPT =
    "classpath:db/seed/seed-news-202605111000.sql";
  private static final String SEED_ARTICLE_EXTERNAL_ID_PREFIX =
    "seed-202605111000-%";
  private static final int EXPECTED_SEED_ARTICLE_COUNT = 3581;

  @Bean
  @ConditionalOnProperty(
    prefix = "app.database.init",
    name = "enabled",
    havingValue = "true"
  )
  public FlywayMigrationStrategy seedAwareFlywayMigrationStrategy(
    DataSource dataSource,
    ResourceLoader resourceLoader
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

      if (isSeedAlreadyApplied(jdbcTemplate)) {
        log.info(
          "Database init seed skipped because seed articles already exist: {}",
          SEED_ARTICLE_EXTERNAL_ID_PREFIX
        );
        return;
      }

      runSeedScript(jdbcTemplate, resourceLoader);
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

  private boolean isSeedAlreadyApplied(JdbcTemplate jdbcTemplate) {
    Integer seedArticleCount = jdbcTemplate.queryForObject(
      """
      SELECT COUNT(*)
      FROM articles
      WHERE external_id LIKE ?
      """,
      Integer.class,
      SEED_ARTICLE_EXTERNAL_ID_PREFIX
    );

    return (
      seedArticleCount != null && seedArticleCount >= EXPECTED_SEED_ARTICLE_COUNT
    );
  }

  private void runSeedScript(JdbcTemplate jdbcTemplate, ResourceLoader resourceLoader) {
    Resource resource = resourceLoader.getResource(SEED_SCRIPT);
    if (!resource.exists()) {
      throw new IllegalStateException(
        "Configured seed script does not exist: " + SEED_SCRIPT
      );
    }

    String sql;
    try {
      sql = StreamUtils.copyToString(
        resource.getInputStream(),
        StandardCharsets.UTF_8
      );
    } catch (IOException exception) {
      throw new IllegalStateException(
        "Failed to read configured seed script: " + SEED_SCRIPT,
        exception
      );
    }
    jdbcTemplate.execute(sql);
    log.info("Database init seed script executed: {}", SEED_SCRIPT);
  }
}
