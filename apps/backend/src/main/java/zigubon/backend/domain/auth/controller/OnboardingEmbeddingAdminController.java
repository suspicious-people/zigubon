package zigubon.backend.domain.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.auth.entity.UserRole;
import zigubon.backend.domain.auth.security.AuthCookieService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.auth.service.OnboardingService;
import zigubon.backend.domain.auth.service.OnboardingService.OnboardingEmbeddingBackfillResult;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/admin/onboarding-embeddings")
public class OnboardingEmbeddingAdminController {

  private final OnboardingService onboardingService;
  private final JwtTokenProvider jwtTokenProvider;
  private final AuthCookieService authCookieService;

  public OnboardingEmbeddingAdminController(
    OnboardingService onboardingService,
    JwtTokenProvider jwtTokenProvider,
    AuthCookieService authCookieService
  ) {
    this.onboardingService = onboardingService;
    this.jwtTokenProvider = jwtTokenProvider;
    this.authCookieService = authCookieService;
  }

  @PostMapping("/backfill")
  public ApiResponse<OnboardingEmbeddingBackfillResult> backfillOnboardingEmbeddings(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestParam(value = "limit", required = false) Integer limit,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = resolveAdminPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      onboardingService.backfillOnboardingEmbeddings(limit)
    );
  }

  private JwtTokenProvider.JwtPrincipal resolveAdminPrincipal(
    String authorization,
    HttpServletRequest request
  ) {
    String token = extractBearerToken(authorization);
    if (token == null) {
      token = authCookieService
        .extractAccessToken(request)
        .orElseThrow(() ->
          new ResponseStatusException(
            HttpStatus.UNAUTHORIZED,
            "Missing access token."
          )
        );
    }

    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(
      token
    );
    if (
      principal.signupPending() ||
      !UserRole.ADMIN.name().equals(principal.role())
    ) {
      throw new ResponseStatusException(
        HttpStatus.FORBIDDEN,
        "Admin role is required."
      );
    }
    return principal;
  }

  private String extractBearerToken(String authorization) {
    if (authorization == null || authorization.isBlank()) {
      return null;
    }
    if (!authorization.startsWith("Bearer ")) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Missing bearer token."
      );
    }

    String token = authorization.substring("Bearer ".length()).trim();
    if (token.isBlank()) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Missing bearer token."
      );
    }
    return token;
  }
}
