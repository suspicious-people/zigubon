package zigubon.backend.global.config;

import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

@Configuration
public class DatabaseInitConfig {

  private static final Logger log = LoggerFactory.getLogger(DatabaseInitConfig.class);
  private static final String SCHEMA = "public";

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
}
