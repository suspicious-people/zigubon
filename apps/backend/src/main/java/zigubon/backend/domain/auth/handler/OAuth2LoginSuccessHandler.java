package zigubon.backend.domain.auth.handler;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import zigubon.backend.domain.auth.dto.response.SocialLoginResult;
import zigubon.backend.domain.auth.security.AuthCookieService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.auth.service.AuthSessionService;
import zigubon.backend.domain.auth.service.SocialAuthService;

@Component
public class OAuth2LoginSuccessHandler implements AuthenticationSuccessHandler {

  private static final String DEFAULT_PROVIDER = "google";
  private static final String QUERY_PROVIDER = "provider";
  private static final String QUERY_STATUS = "status";
  private static final String STATUS_SUCCESS = "success";

  private final SocialAuthService socialAuthService;
  private final JwtTokenProvider jwtTokenProvider;
  private final AuthCookieService authCookieService;
  private final AuthSessionService authSessionService;
  private final String frontendBaseUrl;
  private final String socialCallbackPath;

  public OAuth2LoginSuccessHandler(
    SocialAuthService socialAuthService,
    JwtTokenProvider jwtTokenProvider,
    AuthCookieService authCookieService,
    AuthSessionService authSessionService,
    @Value("${app.auth.frontend-base-url}") String frontendBaseUrl,
    @Value("${app.auth.social-callback-path}") String socialCallbackPath
  ) {
    this.socialAuthService = socialAuthService;
    this.jwtTokenProvider = jwtTokenProvider;
    this.authCookieService = authCookieService;
    this.authSessionService = authSessionService;
    this.frontendBaseUrl = frontendBaseUrl;
    this.socialCallbackPath = socialCallbackPath;
  }

  @Override
  public void onAuthenticationSuccess(
    HttpServletRequest request,
    HttpServletResponse response,
    Authentication authentication
  ) throws IOException, ServletException {
    if (!(authentication instanceof OAuth2AuthenticationToken oauth2Token)) {
      redirectWithError(
        response,
        DEFAULT_PROVIDER,
        "failed",
        "소셜 로그인 인증 정보가 올바르지 않습니다."
      );
      return;
    }

    String registrationId = oauth2Token.getAuthorizedClientRegistrationId();

    OAuth2User oauth2User = oauth2Token.getPrincipal();
    try {
      boolean shouldPreserveSignupPendingToken = hasSignupPendingAccessToken(
        request
      );

      boolean isSocialLinkMode = isSocialLinkMode(request);
      JwtTokenProvider.JwtPrincipal linkPrincipal = isSocialLinkMode
        ? resolveSocialLinkPrincipal(request)
        : null;
      if (isSocialLinkMode && linkPrincipal == null) {
        throw new IllegalStateException("Social link session is not valid.");
      }
      if (linkPrincipal != null) {
        var linkedAccount = socialAuthService.linkOAuthAccountToUser(
          UUID.fromString(linkPrincipal.userId()),
          registrationId,
          oauth2User
        );
        authCookieService.clearSocialLinkModeCookie(response);

        Map<String, String> query = new LinkedHashMap<>();
        query.put(QUERY_PROVIDER, linkedAccount.provider());
        query.put(QUERY_STATUS, STATUS_SUCCESS);
        query.put("userId", linkPrincipal.userId());
        query.put("userRole", linkPrincipal.role());
        query.put("isNewUser", "false");
        query.put("linkMode", "true");
        response.sendRedirect(buildCallbackUrl(query));
        return;
      }

      SocialLoginResult result = socialAuthService.loginWithProvider(
        registrationId,
        oauth2User
      );

      Map<String, String> query = new LinkedHashMap<>();
      query.put(QUERY_PROVIDER, result.provider());
      query.put(QUERY_STATUS, STATUS_SUCCESS);
      query.put("userId", result.userId());
      query.put("userRole", result.userRole());
      query.put("isNewUser", String.valueOf(result.isNewUser()));
      if (result.providerNickname() != null && !result.providerNickname().isBlank()) {
        query.put("providerNickname", result.providerNickname());
      }
      if (shouldPreserveSignupPendingToken) {
        authCookieService.clearRefreshTokenCookie(response);
      } else if (result.isNewUser()) {
        String signupPendingToken = jwtTokenProvider.generateSignupPendingToken(
          result.userId(),
          result.userRole(),
          result.provider(),
          result.providerUserId(),
          result.providerEmail(),
          result.providerNickname()
        );
        authCookieService.writeAccessTokenCookie(
          response,
          signupPendingToken,
          jwtTokenProvider.getAccessExpirationSeconds()
        );
        authCookieService.clearRefreshTokenCookie(response);
      } else {
        AuthSessionService.AuthSession session = authSessionService.issueMemberSession(
          result.userId(),
          result.userRole()
        );
        authCookieService.writeAccessTokenCookie(
          response,
          session.accessToken(),
          jwtTokenProvider.getAccessExpirationSeconds()
        );
        authCookieService.writeRefreshTokenCookie(
          response,
          session.refreshToken(),
          jwtTokenProvider.getRefreshExpirationSeconds()
        );
      }

      response.sendRedirect(buildCallbackUrl(query));
    } catch (Exception e) {
      authCookieService.clearSocialLinkModeCookie(response);
      redirectWithError(
        response,
        registrationId,
        "failed",
        providerDisplayName(registrationId) + " 로그인 처리 중 오류가 발생했습니다."
      );
    }
  }

  private void redirectWithError(
    HttpServletResponse response,
    String provider,
    String status,
    String message
  ) throws IOException {
    Map<String, String> query = new LinkedHashMap<>();
    query.put(QUERY_PROVIDER, normalizeProvider(provider));
    query.put(QUERY_STATUS, status);
    query.put("message", message);
    response.sendRedirect(buildCallbackUrl(query));
  }

  private String buildCallbackUrl(Map<String, String> query) {
    StringBuilder builder = new StringBuilder();
    builder.append(trimTrailingSlash(frontendBaseUrl));
    builder.append(normalizePath(socialCallbackPath));

    if (!query.isEmpty()) {
      builder.append("?");
      boolean isFirst = true;
      for (Map.Entry<String, String> entry : query.entrySet()) {
        if (!isFirst) {
          builder.append("&");
        }
        builder
          .append(encode(entry.getKey()))
          .append("=")
          .append(encode(entry.getValue()));
        isFirst = false;
      }
    }

    return builder.toString();
  }

  private String encode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }

  private String trimTrailingSlash(String value) {
    if (value == null || value.isBlank()) return "http://localhost:3000";
    return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
  }

  private String normalizePath(String value) {
    if (value == null || value.isBlank()) return "/auth/callback/social";
    return value.startsWith("/") ? value : "/" + value;
  }

  private String normalizeProvider(String provider) {
    if (provider == null) return DEFAULT_PROVIDER;
    String value = provider.toLowerCase(Locale.ROOT);
    return DEFAULT_PROVIDER.equals(value) || "kakao".equals(value) || "naver".equals(value)
      ? value
      : DEFAULT_PROVIDER;
  }

  private String providerDisplayName(String provider) {
    String value = normalizeProvider(provider);
    return switch (value) {
      case "kakao" -> "카카오";
      case "naver" -> "네이버";
      default -> "구글";
    };
  }

  private boolean hasSignupPendingAccessToken(HttpServletRequest request) {
    try {
      return authCookieService
        .extractAccessToken(request)
        .map(jwtTokenProvider::parseAccessToken)
        .map(JwtTokenProvider.JwtPrincipal::signupPending)
        .orElse(false);
    } catch (Exception exception) {
      return false;
    }
  }

  private JwtTokenProvider.JwtPrincipal resolveSocialLinkPrincipal(
    HttpServletRequest request
  ) {
    try {
      return authCookieService
        .extractAccessToken(request)
        .map(jwtTokenProvider::parseAccessToken)
        .filter(principal -> !principal.signupPending())
        .orElse(null);
    } catch (Exception exception) {
      return null;
    }
  }

  private boolean isSocialLinkMode(HttpServletRequest request) {
    return authCookieService.extractSocialLinkMode(request).isPresent();
  }
}
