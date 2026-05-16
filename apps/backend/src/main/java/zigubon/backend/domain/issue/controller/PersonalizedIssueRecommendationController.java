package zigubon.backend.domain.issue.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueRecommendationResponse;
import zigubon.backend.domain.issue.service.PersonalizedIssueRecommendationService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping({
  "/api/issues/personalized-recommendations",
  "/api/v1/issues/personalized-recommendations",
})
public class PersonalizedIssueRecommendationController {

  private final PersonalizedIssueRecommendationService recommendationService;
  private final AiRequestPrincipalResolver aiRequestPrincipalResolver;

  public PersonalizedIssueRecommendationController(
    PersonalizedIssueRecommendationService recommendationService,
    AiRequestPrincipalResolver aiRequestPrincipalResolver
  ) {
    this.recommendationService = recommendationService;
    this.aiRequestPrincipalResolver = aiRequestPrincipalResolver;
  }

  @GetMapping
  public ApiResponse<PersonalizedIssueRecommendationResponse> getRecommendations(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestParam(value = "limit", required = false) Integer limit,
    @RequestParam(value = "personaId", required = false) String personaId,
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
      recommendationService.getRecommendations(
        UUID.fromString(principal.userId()),
        limit,
        personaId
      )
    );
  }
}
