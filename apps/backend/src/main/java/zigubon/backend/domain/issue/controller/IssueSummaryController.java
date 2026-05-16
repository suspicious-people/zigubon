package zigubon.backend.domain.issue.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.issue.dto.request.IssueDetailEnsureRequest;
import zigubon.backend.domain.issue.dto.response.IssueDetailEnsureResponse;
import zigubon.backend.domain.issue.dto.response.IssueSummaryGenerationResponse;
import zigubon.backend.domain.issue.dto.response.IssueCountryResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueSummaryResponse;
import zigubon.backend.domain.issue.service.CountryIssueFeedService;
import zigubon.backend.domain.issue.service.IssueDetailEnsureService;
import zigubon.backend.domain.issue.service.IssueSummaryGenerationService;
import zigubon.backend.domain.issue.service.PersonalizedIssueSummaryService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/v1/issues")
public class IssueSummaryController {

  private final IssueSummaryGenerationService issueSummaryGenerationService;
  private final PersonalizedIssueSummaryService personalizedIssueSummaryService;
  private final CountryIssueFeedService countryIssueFeedService;
  private final IssueDetailEnsureService issueDetailEnsureService;
  private final AiRequestPrincipalResolver aiRequestPrincipalResolver;

  public IssueSummaryController(
    IssueSummaryGenerationService issueSummaryGenerationService,
    PersonalizedIssueSummaryService personalizedIssueSummaryService,
    CountryIssueFeedService countryIssueFeedService,
    IssueDetailEnsureService issueDetailEnsureService,
    AiRequestPrincipalResolver aiRequestPrincipalResolver
  ) {
    this.issueSummaryGenerationService = issueSummaryGenerationService;
    this.personalizedIssueSummaryService = personalizedIssueSummaryService;
    this.countryIssueFeedService = countryIssueFeedService;
    this.issueDetailEnsureService = issueDetailEnsureService;
    this.aiRequestPrincipalResolver = aiRequestPrincipalResolver;
  }

  @PostMapping("/{issueId}/detail/ensure")
  public ApiResponse<IssueDetailEnsureResponse> ensureIssueDetail(
    @PathVariable UUID issueId,
    @RequestBody(required = false) IssueDetailEnsureRequest body,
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
      issueDetailEnsureService.ensureIssueDetail(
        issueId,
        body,
        requestId,
        traceId,
        principal
          .filter(user -> !user.signupPending())
          .map(JwtTokenProvider.JwtPrincipal::userId)
          .orElse(null)
      )
    );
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

  @PostMapping("/{issueId}/personalized-summary/generate")
  public ApiResponse<PersonalizedIssueSummaryResponse> generatePersonalizedIssueSummary(
    @PathVariable UUID issueId,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    @org.springframework.web.bind.annotation.RequestParam(value = "personaId", required = false) String personaId,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = aiRequestPrincipalResolver
      .resolveOptionalPrincipal(authorization, request)
      .filter(user -> !user.signupPending())
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.UNAUTHORIZED,
          "Login is required."
        )
      );

    return ApiResponse.success(
        personalizedIssueSummaryService.getOrCreatePersonalizedSummary(
          issueId,
          UUID.fromString(principal.userId()),
          personaId,
          requestId,
          traceId
        )
    );
  }

  @PostMapping("/{issueId}/related-countries/generate")
  public ApiResponse<List<IssueCountryResponse>> generateIssueRelatedCountries(
    @PathVariable UUID issueId,
    @org.springframework.web.bind.annotation.RequestParam(value = "countryCode", required = false)
    String countryCode,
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
      countryIssueFeedService.generateIssueRelatedCountries(
        issueId,
        countryCode,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
    );
  }
}
