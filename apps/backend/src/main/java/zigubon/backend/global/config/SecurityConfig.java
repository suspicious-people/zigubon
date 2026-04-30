package zigubon.backend.global.config;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import zigubon.backend.domain.auth.handler.OAuth2LoginFailureHandler;
import zigubon.backend.domain.auth.handler.OAuth2LoginSuccessHandler;

@Configuration
public class SecurityConfig {

  private final OAuth2LoginSuccessHandler oAuth2LoginSuccessHandler;
  private final OAuth2LoginFailureHandler oAuth2LoginFailureHandler;
  private final String frontendBaseUrl;
  private final String corsAllowedOrigins;

  public SecurityConfig(
    OAuth2LoginSuccessHandler oAuth2LoginSuccessHandler,
    OAuth2LoginFailureHandler oAuth2LoginFailureHandler,
    @Value("${app.auth.frontend-base-url:http://localhost:3000}") String frontendBaseUrl,
    @Value("${app.cors.allowed-origins:}") String corsAllowedOrigins
  ) {
    this.oAuth2LoginSuccessHandler = oAuth2LoginSuccessHandler;
    this.oAuth2LoginFailureHandler = oAuth2LoginFailureHandler;
    this.frontendBaseUrl = frontendBaseUrl;
    this.corsAllowedOrigins = corsAllowedOrigins;
  }

  @Bean
  public SecurityFilterChain securityFilterChain(HttpSecurity http)
    throws Exception {
    http
      .cors(cors -> cors.configurationSource(corsConfigurationSource()))
      .csrf(AbstractHttpConfigurer::disable)
      .formLogin(AbstractHttpConfigurer::disable)
      .httpBasic(AbstractHttpConfigurer::disable)
      .oauth2ResourceServer(AbstractHttpConfigurer::disable)
      .oauth2Login(oauth2 ->
        oauth2
          .authorizationEndpoint(authorization ->
            authorization.baseUri("/api/oauth2/authorization")
          )
          .redirectionEndpoint(redirection ->
            redirection.baseUri("/api/login/oauth2/code/*")
          )
          .successHandler(oAuth2LoginSuccessHandler)
          .failureHandler(oAuth2LoginFailureHandler)
      )
      .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());

    return http.build();
  }

  @Bean
  public CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration configuration = new CorsConfiguration();
    configuration.setAllowedOrigins(resolveAllowedOrigins());
    configuration.setAllowedMethods(
      List.of(
        HttpMethod.GET.name(),
        HttpMethod.POST.name(),
        HttpMethod.PUT.name(),
        HttpMethod.PATCH.name(),
        HttpMethod.DELETE.name(),
        HttpMethod.OPTIONS.name()
      )
    );
    configuration.setAllowedHeaders(
      List.of(
        HttpHeaders.ACCEPT,
        HttpHeaders.AUTHORIZATION,
        HttpHeaders.CONTENT_TYPE,
        "x-request-id",
        "x-chatbot-trace-id",
        "x-user-id"
      )
    );
    configuration.setAllowCredentials(true);
    configuration.setMaxAge(3600L);

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/**", configuration);
    return source;
  }

  private List<String> resolveAllowedOrigins() {
    Set<String> origins = new LinkedHashSet<>();
    addOrigin(origins, frontendBaseUrl);
    addOrigin(origins, "http://localhost:3000");
    addOrigin(origins, "http://127.0.0.1:3000");

    if (corsAllowedOrigins != null && !corsAllowedOrigins.isBlank()) {
      Arrays
        .stream(corsAllowedOrigins.split(","))
        .forEach(origin -> addOrigin(origins, origin));
    }

    return List.copyOf(origins);
  }

  private void addOrigin(Set<String> origins, String origin) {
    if (origin == null) {
      return;
    }

    String normalized = origin.trim();
    while (normalized.endsWith("/")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    if (!normalized.isBlank() && !"*".equals(normalized)) {
      origins.add(normalized);
    }
  }
}
