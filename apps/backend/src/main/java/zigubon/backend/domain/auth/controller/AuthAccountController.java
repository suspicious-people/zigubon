package zigubon.backend.domain.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import zigubon.backend.domain.auth.dto.request.SocialLinkConfirmRequest;
import zigubon.backend.domain.auth.dto.request.SocialSignupCompleteRequest;
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.MySocialAccountResponse;
import zigubon.backend.domain.auth.dto.response.SocialLinkConfirmResponse;
import zigubon.backend.domain.auth.dto.response.UserSummaryResponse;
import zigubon.backend.domain.auth.security.AuthCookieService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.auth.service.AuthSessionService;
import zigubon.backend.domain.auth.service.OnboardingService;
import zigubon.backend.domain.auth.service.SocialAuthService;
import zigubon.backend.domain.persona.dto.request.CompanyContextDraftRequest;
import zigubon.backend.domain.persona.dto.response.CompanyContextDraftResponse;
import zigubon.backend.domain.persona.service.CompanyContextDraftService;
import zigubon.backend.global.dto.ApiResponse;
import java.util.List;

@RestController
@RequestMapping("/api/auth")
public class AuthAccountController {

  private static final String USER_ID_FIELD = "userId";

  private final SocialAuthService socialAuthService;
  private final JwtTokenProvider jwtTokenProvider;
  private final AuthCookieService authCookieService;
  private final AuthSessionService authSessionService;
  private final OnboardingService onboardingService;
  private final CompanyContextDraftService companyContextDraftService;

  public AuthAccountController(
    SocialAuthService socialAuthService,
    JwtTokenProvider jwtTokenProvider,
    AuthCookieService authCookieService,
    AuthSessionService authSessionService,
    OnboardingService onboardingService,
    CompanyContextDraftService companyContextDraftService
  ) {
    this.socialAuthService = socialAuthService;
    this.jwtTokenProvider = jwtTokenProvider;
    this.authCookieService = authCookieService;
    this.authSessionService = authSessionService;
    this.onboardingService = onboardingService;
    this.companyContextDraftService = companyContextDraftService;
  }

  @GetMapping("/users/{userId}/summary")
  public ApiResponse<UserSummaryResponse> getUserSummary(
    @PathVariable(USER_ID_FIELD) String userId,
    @RequestParam(value = "provider", required = false) String provider
  ) {
    return ApiResponse.success(
      socialAuthService.getUserSummary(parseUuid(userId, USER_ID_FIELD), provider)
    );
  }

  @PostMapping("/social/link/confirm")
  public ApiResponse<SocialLinkConfirmResponse> confirmSocialLink(
    @RequestBody SocialLinkConfirmRequest request,
    HttpServletRequest httpServletRequest,
    HttpServletResponse httpServletResponse
  ) {
    UUID sourceUserId = parseUuid(request.sourceUserId(), "sourceUserId");
    UUID targetUserId = parseUuid(request.targetUserId(), "targetUserId");
    String sourceAccessToken = resolveSourceAccessToken(httpServletRequest);

    SocialLinkConfirmResponse linkResult = socialAuthService.linkSocialAccountToExistingUser(
      sourceUserId,
      request.sourceProvider(),
      targetUserId,
      sourceAccessToken
    );
    AuthSessionService.AuthSession memberSession = authSessionService.issueMemberSession(
      linkResult.userId(),
      linkResult.userRole()
    );
    writeMemberSessionCookies(httpServletResponse, memberSession);

    return ApiResponse.success(
      new SocialLinkConfirmResponse(
        linkResult.userId(),
        linkResult.userRole(),
        linkResult.linkedProvider()
      )
    );
  }

  @PostMapping("/social/signup/complete")
  public ApiResponse<SocialLinkConfirmResponse> completeSocialSignup(
    @RequestBody SocialSignupCompleteRequest request,
    HttpServletRequest httpServletRequest,
    HttpServletResponse httpServletResponse
  ) {
    String sourceAccessToken = resolveSourceAccessToken(httpServletRequest);
    SocialLinkConfirmResponse signupResult = socialAuthService.completeSocialSignup(
      sourceAccessToken,
      request.onboarding()
    );
    AuthSessionService.AuthSession memberSession = authSessionService.issueMemberSession(
      signupResult.userId(),
      signupResult.userRole()
    );
    writeMemberSessionCookies(httpServletResponse, memberSession);

    return ApiResponse.success(
      new SocialLinkConfirmResponse(
        signupResult.userId(),
        signupResult.userRole(),
        signupResult.linkedProvider()
      )
    );
  }

  @PostMapping("/signup/company-context/draft")
  public ApiResponse<CompanyContextDraftResponse> createSignupCompanyContextDraft(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    @RequestBody CompanyContextDraftRequest draftRequest,
    HttpServletRequest request
  ) {
    String token = resolveAccessToken(authorization, request);
    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(token);
    if (!principal.signupPending()) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Signup pending session is required."
      );
    }
    UUID pendingUserId = parseUuid(principal.userId(), USER_ID_FIELD);
    return ApiResponse.success(
      companyContextDraftService.createDraft(
        pendingUserId,
        draftRequest,
        requestId,
        traceId
      )
    );
  }

  @PostMapping("/refresh")
  public ApiResponse<AuthMeResponse> refresh(
    HttpServletRequest request,
    HttpServletResponse response
  ) {
    String refreshToken = authCookieService
      .extractRefreshToken(request)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.UNAUTHORIZED,
          "Missing refresh token."
        )
      );
    AuthSessionService.AuthSession refreshedSession = authSessionService.refreshSession(
      refreshToken
    );
    writeMemberSessionCookies(response, refreshedSession);

    return ApiResponse.success(
      new AuthMeResponse(
        refreshedSession.userId(),
        "",
        List.of(refreshedSession.userRole())
      )
    );
  }

  @PostMapping("/logout")
  public ApiResponse<Void> logout(
    HttpServletRequest request,
    HttpServletResponse response
  ) {
    authCookieService
      .extractRefreshToken(request)
      .ifPresent(authSessionService::revokeRefreshTokenQuietly);
    authCookieService.clearAuthCookies(response);
    return ApiResponse.success();
  }

  @GetMapping("/me")
  public ApiResponse<AuthMeResponse> getMe(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    String token = resolveAccessToken(authorization, request);
    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(token);
    if (principal.signupPending()) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Signup is not completed."
      );
    }
    return ApiResponse.success(
      new AuthMeResponse(principal.userId(), "", List.of(principal.role()))
    );
  }

  @GetMapping("/me/social-accounts")
  public ApiResponse<List<MySocialAccountResponse>> getMySocialAccounts(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = resolveMemberPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      socialAuthService.getMySocialAccounts(parseUuid(principal.userId(), USER_ID_FIELD))
    );
  }

  @DeleteMapping("/me/social-accounts/{provider}")
  public ApiResponse<Void> unlinkMySocialAccount(
    @PathVariable("provider") String provider,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = resolveMemberPrincipal(
      authorization,
      request
    );
    socialAuthService.unlinkMySocialAccount(
      parseUuid(principal.userId(), USER_ID_FIELD),
      provider
    );

    return ApiResponse.success();
  }

  @GetMapping("/me/onboarding")
  public ApiResponse<OnboardingResponse> getMyOnboarding(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = resolveMemberPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      onboardingService.getUserOnboarding(parseUuid(principal.userId(), USER_ID_FIELD))
    );
  }

  @PostMapping("/me/onboarding")
  public ApiResponse<OnboardingResponse> updateMyOnboarding(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestBody SignupOnboardingRequest onboarding,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = resolveMemberPrincipal(
      authorization,
      request
    );
    UUID userId = parseUuid(principal.userId(), USER_ID_FIELD);
    onboardingService.saveSignupOnboarding(userId, onboarding);

    return ApiResponse.success(onboardingService.getUserOnboarding(userId));
  }

  private JwtTokenProvider.JwtPrincipal resolveMemberPrincipal(
    String authorization,
    HttpServletRequest request
  ) {
    String token = resolveAccessToken(authorization, request);
    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(token);
    if (principal.signupPending()) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Signup is not completed."
      );
    }
    return principal;
  }

  private void writeMemberSessionCookies(
    HttpServletResponse response,
    AuthSessionService.AuthSession memberSession
  ) {
    authCookieService.writeAccessTokenCookie(
      response,
      memberSession.accessToken(),
      jwtTokenProvider.getAccessExpirationSeconds()
    );
    authCookieService.writeRefreshTokenCookie(
      response,
      memberSession.refreshToken(),
      jwtTokenProvider.getRefreshExpirationSeconds()
    );
  }

  private String resolveAccessToken(
    String authorization,
    HttpServletRequest request
  ) {
    String headerToken = extractBearerToken(authorization);
    if (headerToken != null) {
      return headerToken;
    }

    return authCookieService
      .extractAccessToken(request)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.UNAUTHORIZED,
          "Missing access token."
        )
      );
  }

  private String resolveSourceAccessToken(HttpServletRequest request) {
    return authCookieService
      .extractAccessToken(request)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "sourceAccessToken is required."
        )
      );
  }

  private UUID parseUuid(String value, String fieldName) {
    try {
      return UUID.fromString(value);
    } catch (Exception exception) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "Invalid " + fieldName
      );
    }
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

  public record AuthMeResponse(String userId, String email, List<String> roles) {}
}
