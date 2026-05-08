package zigubon.backend.domain.auth.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class AuthCookieService {

  private static final String SOCIAL_LINK_MODE_COOKIE_NAME = "social_link_mode";

  private final String accessTokenCookieName;
  private final String refreshTokenCookieName;
  private final String cookieDomain;
  private final String cookiePath;
  private final boolean cookieSecure;
  private final String cookieSameSite;

  public AuthCookieService(
    @Value("${app.auth.cookie.access-token-name:access_token}") String accessTokenCookieName,
    @Value("${app.auth.cookie.refresh-token-name:refresh_token}") String refreshTokenCookieName,
    @Value("${app.auth.cookie.domain:}") String cookieDomain,
    @Value("${app.auth.cookie.path:/}") String cookiePath,
    @Value("${app.auth.cookie.secure:false}") boolean cookieSecure,
    @Value("${app.auth.cookie.same-site:Lax}") String cookieSameSite
  ) {
    this.accessTokenCookieName = accessTokenCookieName;
    this.refreshTokenCookieName = refreshTokenCookieName;
    this.cookieDomain = cookieDomain == null ? "" : cookieDomain.trim();
    this.cookiePath = cookiePath == null || cookiePath.isBlank()
      ? "/"
      : cookiePath.trim();
    this.cookieSecure = cookieSecure;
    this.cookieSameSite = cookieSameSite == null || cookieSameSite.isBlank()
      ? "Lax"
      : cookieSameSite.trim();
  }

  public Optional<String> extractAccessToken(HttpServletRequest request) {
    return extractCookieValue(request, accessTokenCookieName);
  }

  public Optional<String> extractRefreshToken(HttpServletRequest request) {
    return extractCookieValue(request, refreshTokenCookieName);
  }

  public void writeAccessTokenCookie(
    HttpServletResponse response,
    String accessToken,
    long maxAgeSeconds
  ) {
    addCookie(response, accessTokenCookieName, accessToken, maxAgeSeconds);
  }

  public void writeRefreshTokenCookie(
    HttpServletResponse response,
    String refreshToken,
    long maxAgeSeconds
  ) {
    addCookie(response, refreshTokenCookieName, refreshToken, maxAgeSeconds);
  }

  public void clearAccessTokenCookie(HttpServletResponse response) {
    addCookie(response, accessTokenCookieName, "", 0);
  }

  public void clearRefreshTokenCookie(HttpServletResponse response) {
    addCookie(response, refreshTokenCookieName, "", 0);
  }

  public void clearAuthCookies(HttpServletResponse response) {
    clearAccessTokenCookie(response);
    clearRefreshTokenCookie(response);
  }

  public Optional<String> extractSocialLinkMode(HttpServletRequest request) {
    return extractCookieValue(request, SOCIAL_LINK_MODE_COOKIE_NAME);
  }

  public void writeSocialLinkModeCookie(HttpServletResponse response) {
    addCookie(response, SOCIAL_LINK_MODE_COOKIE_NAME, "1", 300);
  }

  public void clearSocialLinkModeCookie(HttpServletResponse response) {
    addCookie(response, SOCIAL_LINK_MODE_COOKIE_NAME, "", 0);
  }

  private Optional<String> extractCookieValue(
    HttpServletRequest request,
    String cookieName
  ) {
    Cookie[] cookies = request.getCookies();
    if (cookies == null || cookies.length == 0) {
      return Optional.empty();
    }

    return Arrays
      .stream(cookies)
      .filter(cookie -> cookieName.equals(cookie.getName()))
      .map(Cookie::getValue)
      .map(value -> value == null ? "" : value.trim())
      .filter(value -> !value.isBlank())
      .findFirst();
  }

  private void addCookie(
    HttpServletResponse response,
    String name,
    String value,
    long maxAgeSeconds
  ) {
    ResponseCookie.ResponseCookieBuilder builder = ResponseCookie
      .from(name, value == null ? "" : value)
      .httpOnly(true)
      .secure(cookieSecure)
      .path(cookiePath)
      .sameSite(cookieSameSite)
      .maxAge(Duration.ofSeconds(Math.max(0, maxAgeSeconds)));

    if (!cookieDomain.isBlank()) {
      builder.domain(cookieDomain);
    }

    response.addHeader(HttpHeaders.SET_COOKIE, builder.build().toString());
  }
}
