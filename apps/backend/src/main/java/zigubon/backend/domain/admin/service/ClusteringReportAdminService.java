package zigubon.backend.domain.admin.service;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriUtils;
import zigubon.backend.global.ai.AiServiceUrlResolver;

@Service
public class ClusteringReportAdminService {

  private final RestClient restClient;
  private final AiServiceUrlResolver aiServiceUrlResolver;

  public ClusteringReportAdminService(
    RestClient.Builder restClientBuilder,
    AiServiceUrlResolver aiServiceUrlResolver
  ) {
    this.restClient = restClientBuilder.build();
    this.aiServiceUrlResolver = aiServiceUrlResolver;
  }

  public ResponseEntity<String> listRuns() {
    return get("/internal/clustering-reports", MediaType.APPLICATION_JSON);
  }

  public ResponseEntity<String> getRun(String runName) {
    return get(
      "/internal/clustering-reports/" + encodePathSegment(runName),
      MediaType.APPLICATION_JSON
    );
  }

  public ResponseEntity<String> getReportFile(String runName, String fileName) {
    return get(
      "/internal/clustering-reports/" +
        encodePathSegment(runName) +
        "/" +
        encodePathSegment(fileName),
      MediaType.TEXT_HTML
    );
  }

  public ResponseEntity<String> listMonitorReports() {
    return get("/internal/clustering-reports/monitor", MediaType.APPLICATION_JSON);
  }

  public ResponseEntity<String> getMonitorReport(String fileName) {
    return get(
      "/internal/clustering-reports/monitor/" + encodePathSegment(fileName),
      MediaType.TEXT_HTML
    );
  }

  private ResponseEntity<String> get(String path, MediaType accept) {
    try {
      ResponseEntity<String> response = restClient
        .get()
        .uri(URI.create(aiServiceUrlResolver.buildUrl(path)))
        .accept(accept)
        .retrieve()
        .toEntity(String.class);

      return withResponseHeaders(response);
    } catch (RestClientResponseException exception) {
      return ResponseEntity.status(exception.getStatusCode())
        .headers(resolveErrorHeaders(exception))
        .body(exception.getResponseBodyAsString());
    } catch (ResourceAccessException exception) {
      throw new ResponseStatusException(
        HttpStatus.BAD_GATEWAY,
        "AI service is not reachable.",
        exception
      );
    }
  }

  private ResponseEntity<String> withResponseHeaders(
    ResponseEntity<String> response
  ) {
    HttpHeaders headers = new HttpHeaders();
    MediaType contentType = response.getHeaders().getContentType();
    if (contentType != null) {
      headers.setContentType(contentType);
    }
    headers.setCacheControl("no-store");

    return ResponseEntity.status(response.getStatusCode())
      .headers(headers)
      .body(response.getBody());
  }

  private HttpHeaders resolveErrorHeaders(
    RestClientResponseException exception
  ) {
    HttpHeaders headers = new HttpHeaders();
    MediaType contentType =
      exception.getResponseHeaders() != null
        ? exception.getResponseHeaders().getContentType()
        : null;
    headers.setContentType(
      contentType != null ? contentType : MediaType.APPLICATION_JSON
    );
    headers.setCacheControl("no-store");
    return headers;
  }

  private String encodePathSegment(String value) {
    return UriUtils.encodePathSegment(value, StandardCharsets.UTF_8);
  }
}
