package zigubon.backend.global.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import zigubon.backend.domain.auth.handler.OAuth2LoginFailureHandler;
import zigubon.backend.domain.auth.handler.OAuth2LoginSuccessHandler;

@Configuration
public class SecurityConfig {

  private final OAuth2LoginSuccessHandler oAuth2LoginSuccessHandler;
  private final OAuth2LoginFailureHandler oAuth2LoginFailureHandler;

  public SecurityConfig(
    OAuth2LoginSuccessHandler oAuth2LoginSuccessHandler,
    OAuth2LoginFailureHandler oAuth2LoginFailureHandler
  ) {
    this.oAuth2LoginSuccessHandler = oAuth2LoginSuccessHandler;
    this.oAuth2LoginFailureHandler = oAuth2LoginFailureHandler;
  }

  @Bean
  public SecurityFilterChain securityFilterChain(HttpSecurity http)
    throws Exception {
    http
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
}
