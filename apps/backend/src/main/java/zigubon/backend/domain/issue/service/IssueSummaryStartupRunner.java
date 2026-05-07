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
    // TODO: 뉴스 파이프라인이 1시간 단위로 안정화되면 서버 기동 훅이 아니라
    // 파이프라인 완료 이벤트나 스케줄러에서 같은 보강 로직을 호출하도록 옮긴다.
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
