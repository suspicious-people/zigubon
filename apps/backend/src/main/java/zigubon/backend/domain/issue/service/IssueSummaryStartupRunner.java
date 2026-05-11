package zigubon.backend.domain.issue.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
  prefix = "app.issue-summary.bootstrap",
  name = "enabled",
  havingValue = "true",
  matchIfMissing = true
)
public class IssueSummaryStartupRunner {

  private static final Logger log = LoggerFactory.getLogger(
    IssueSummaryStartupRunner.class
  );

  private final IssueSummaryBootstrapService issueSummaryBootstrapService;

  public IssueSummaryStartupRunner(
    IssueSummaryBootstrapService issueSummaryBootstrapService
  ) {
    this.issueSummaryBootstrapService = issueSummaryBootstrapService;
  }

  @EventListener(ApplicationReadyEvent.class)
  public void ensureIssueSummariesOnStartup() {
    // Startup summary bootstrap is best-effort: failures are logged but must
    // not block the application from becoming ready.
    try {
      issueSummaryBootstrapService.ensureLatestPipelineSummaries();
    } catch (RuntimeException exception) {
      log.warn(
        "[issue-summary-bootstrap] startup hook failed error={}",
        exception.getMessage()
      );
    }
  }
}
