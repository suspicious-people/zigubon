package zigubon.backend.domain.ai.service;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.springframework.stereotype.Component;
import zigubon.backend.domain.auth.security.AuthCookieService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;

@Component
public class AiRequestPrincipalResolver {

  private final AuthCookieService authCookieService;
  private final JwtTokenProvider jwtTokenProvider;

  public AiRequestPrincipalResolver(
    AuthCookieService authCookieService,
    JwtTokenProvider jwtTokenProvider
  ) {
    this.authCookieService = authCookieService;
    this.jwtTokenProvider = jwtTokenProvider;
  }

  public Optional<JwtTokenProvider.JwtPrincipal> resolveOptionalPrincipal(
    String authorization,
    HttpServletRequest request
  ) {
    try {
      String token = extractBearerToken(authorization)
        .or(() -> authCookieService.extractAccessToken(request))
        .orElse(null);

      if (token == null || token.isBlank()) {
        return Optional.empty();
      }

      return Optional.of(jwtTokenProvider.parseAccessToken(token));
    } catch (Exception exception) {
      return Optional.empty();
    }
  }

  private Optional<String> extractBearerToken(String authorization) {
    if (authorization == null || authorization.isBlank()) {
      return Optional.empty();
    }

    if (!authorization.startsWith("Bearer ")) {
      return Optional.empty();
    }

    String token = authorization.substring("Bearer ".length()).trim();
    if (token.isBlank()) {
      return Optional.empty();
    }

    return Optional.of(token);
  }
}
