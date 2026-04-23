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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.stereotype.Component;

@Component
public class OAuth2LoginFailureHandler implements AuthenticationFailureHandler {

  private final String frontendBaseUrl;
  private final String socialCallbackPath;

  public OAuth2LoginFailureHandler(
    @Value("${app.auth.frontend-base-url}") String frontendBaseUrl,
    @Value("${app.auth.social-callback-path}") String socialCallbackPath
  ) {
    this.frontendBaseUrl = frontendBaseUrl;
    this.socialCallbackPath = socialCallbackPath;
  }

  @Override
  public void onAuthenticationFailure(
    HttpServletRequest request,
    HttpServletResponse response,
    AuthenticationException exception
  ) throws IOException, ServletException {
    String provider = resolveProviderFromRequest(request);
    String status = isUserCancelled(exception) ? "cancel" : "failed";
    String providerLabel = providerDisplayName(provider);
    String message = "failed".equals(status)
      ? providerLabel + " 로그인에 실패했습니다."
      : "사용자가 " + providerLabel + " 로그인을 취소했습니다.";

    Map<String, String> query = new LinkedHashMap<>();
    query.put("provider", provider);
    query.put("status", status);
    query.put("message", message);

    response.sendRedirect(buildCallbackUrl(query));
  }

  private boolean isUserCancelled(AuthenticationException exception) {
    if (exception instanceof OAuth2AuthenticationException oauth2Exception) {
      String errorCode = oauth2Exception.getError().getErrorCode();
      return "access_denied".equalsIgnoreCase(errorCode);
    }
    String message = exception.getMessage();
    return message != null && message.toLowerCase().contains("access_denied");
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

  private String resolveProviderFromRequest(HttpServletRequest request) {
    String uri = request.getRequestURI();
    if (uri == null) return "google";

    String normalized = uri.toLowerCase(Locale.ROOT);
    if (normalized.contains("/kakao")) return "kakao";
    if (normalized.contains("/naver")) return "naver";
    return "google";
  }

  private String providerDisplayName(String provider) {
    return switch (provider) {
      case "kakao" -> "카카오";
      case "naver" -> "네이버";
      default -> "구글";
    };
  }
}
