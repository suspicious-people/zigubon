package zigubon.backend.domain.admin.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.admin.service.PipelineControlAdminService;
import zigubon.backend.domain.auth.entity.UserRole;
import zigubon.backend.domain.auth.security.AuthCookieService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;

@RestController
@RequestMapping("/api/admin/pipeline-control")
public class PipelineControlAdminController {

  private final PipelineControlAdminService pipelineControlAdminService;
  private final JwtTokenProvider jwtTokenProvider;
  private final AuthCookieService authCookieService;

  public PipelineControlAdminController(
    PipelineControlAdminService pipelineControlAdminService,
    JwtTokenProvider jwtTokenProvider,
    AuthCookieService authCookieService
  ) {
    this.pipelineControlAdminService = pipelineControlAdminService;
    this.jwtTokenProvider = jwtTokenProvider;
    this.authCookieService = authCookieService;
  }

  @GetMapping("/status")
  public ResponseEntity<String> getStatus(
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return pipelineControlAdminService.getStatus();
  }

  @PostMapping("/pause")
  public ResponseEntity<String> pause(
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return pipelineControlAdminService.pause();
  }

  @PostMapping("/resume")
  public ResponseEntity<String> resume(
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return pipelineControlAdminService.resume();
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
