package zigubon.backend.domain.issue.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import java.util.UUID;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.issue.dto.response.IssueSummaryGenerationResponse;
import zigubon.backend.domain.issue.service.IssueSummaryGenerationService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/v1/issues")
public class IssueSummaryController {

  private final IssueSummaryGenerationService issueSummaryGenerationService;
  private final AiRequestPrincipalResolver aiRequestPrincipalResolver;

  public IssueSummaryController(
    IssueSummaryGenerationService issueSummaryGenerationService,
    AiRequestPrincipalResolver aiRequestPrincipalResolver
  ) {
    this.issueSummaryGenerationService = issueSummaryGenerationService;
    this.aiRequestPrincipalResolver = aiRequestPrincipalResolver;
  }

  @PostMapping("/{issueId}/summary/generate")
  public ApiResponse<IssueSummaryGenerationResponse> generateIssueSummary(
    @PathVariable UUID issueId,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      issueSummaryGenerationService.generateIssueSummary(
        issueId,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
    );
  }
}
