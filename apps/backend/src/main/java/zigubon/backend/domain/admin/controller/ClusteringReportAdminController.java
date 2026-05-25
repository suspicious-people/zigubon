package zigubon.backend.domain.admin.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.admin.service.ClusteringReportAdminService;
import zigubon.backend.domain.auth.entity.UserRole;
import zigubon.backend.domain.auth.security.AuthCookieService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;

@RestController
@RequestMapping("/api/admin/clustering-reports")
public class ClusteringReportAdminController {

  private final ClusteringReportAdminService clusteringReportAdminService;
  private final JwtTokenProvider jwtTokenProvider;
  private final AuthCookieService authCookieService;

  public ClusteringReportAdminController(
    ClusteringReportAdminService clusteringReportAdminService,
    JwtTokenProvider jwtTokenProvider,
    AuthCookieService authCookieService
  ) {
    this.clusteringReportAdminService = clusteringReportAdminService;
    this.jwtTokenProvider = jwtTokenProvider;
    this.authCookieService = authCookieService;
  }

  @GetMapping
  public ResponseEntity<String> listClusteringReportRuns(
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return clusteringReportAdminService.listRuns();
  }

  @GetMapping("/{runName}")
  public ResponseEntity<String> getClusteringReportRun(
    @PathVariable String runName,
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return clusteringReportAdminService.getRun(runName);
  }

  @GetMapping("/{runName}/{fileName}")
  public ResponseEntity<String> getClusteringReportFile(
    @PathVariable String runName,
    @PathVariable String fileName,
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return clusteringReportAdminService.getReportFile(runName, fileName);
  }

  @GetMapping("/monitor")
  public ResponseEntity<String> listMonitorReports(
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return clusteringReportAdminService.listMonitorReports();
  }

  @GetMapping("/monitor/{fileName}")
  public ResponseEntity<String> getMonitorReport(
    @PathVariable String fileName,
    @RequestHeader(
      value = "Authorization",
      required = false
    ) String authorization,
    HttpServletRequest request
  ) {
    resolveAdminPrincipal(authorization, request);
    return clusteringReportAdminService.getMonitorReport(fileName);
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
