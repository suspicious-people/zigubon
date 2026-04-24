package zigubon.backend.domain.auth.controller;

import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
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
import zigubon.backend.domain.auth.dto.response.SocialLinkConfirmResponse;
import zigubon.backend.domain.auth.dto.response.UserSummaryResponse;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.auth.service.SocialAuthService;
import zigubon.backend.global.dto.ApiResponse;
import java.util.List;

@RestController
@RequestMapping("/api/auth")
public class AuthAccountController {

  private final SocialAuthService socialAuthService;
  private final JwtTokenProvider jwtTokenProvider;

  public AuthAccountController(
    SocialAuthService socialAuthService,
    JwtTokenProvider jwtTokenProvider
  ) {
    this.socialAuthService = socialAuthService;
    this.jwtTokenProvider = jwtTokenProvider;
  }

  @GetMapping("/users/{userId}/summary")
  public ApiResponse<UserSummaryResponse> getUserSummary(
    @PathVariable("userId") String userId,
    @RequestParam(value = "provider", required = false) String provider
  ) {
    return ApiResponse.success(
      socialAuthService.getUserSummary(parseUuid(userId, "userId"), provider)
    );
  }

  @PostMapping("/social/link/confirm")
  public ApiResponse<SocialLinkConfirmResponse> confirmSocialLink(
    @RequestBody SocialLinkConfirmRequest request
  ) {
    UUID sourceUserId = parseUuid(request.sourceUserId(), "sourceUserId");
    UUID targetUserId = parseUuid(request.targetUserId(), "targetUserId");

    return ApiResponse.success(
      socialAuthService.linkSocialAccountToExistingUser(
        sourceUserId,
        request.sourceProvider(),
        targetUserId,
        request.sourceAccessToken()
      )
    );
  }

  @PostMapping("/social/signup/complete")
  public ApiResponse<SocialLinkConfirmResponse> completeSocialSignup(
    @RequestBody SocialSignupCompleteRequest request
  ) {
    return ApiResponse.success(
      socialAuthService.completeSocialSignup(request.sourceAccessToken())
    );
  }

  @GetMapping("/me")
  public ApiResponse<AuthMeResponse> getMe(
    @RequestHeader(value = "Authorization", required = false) String authorization
  ) {
    String token = extractBearerToken(authorization);
    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(
      token
    );
    return ApiResponse.success(
      new AuthMeResponse(principal.userId(), "", List.of(principal.role()))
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
    if (authorization == null || !authorization.startsWith("Bearer ")) {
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
