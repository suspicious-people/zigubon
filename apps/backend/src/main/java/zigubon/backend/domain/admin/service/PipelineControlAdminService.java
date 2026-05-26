package zigubon.backend.domain.admin.service;

import java.net.URI;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.global.ai.AiServiceUrlResolver;

@Service
public class PipelineControlAdminService {

  private final RestClient restClient;
  private final AiServiceUrlResolver aiServiceUrlResolver;

  public PipelineControlAdminService(
    RestClient.Builder restClientBuilder,
    AiServiceUrlResolver aiServiceUrlResolver
  ) {
    this.restClient = restClientBuilder.build();
    this.aiServiceUrlResolver = aiServiceUrlResolver;
  }

  public ResponseEntity<String> getStatus() {
    return get("/internal/pipeline-control/status");
  }

  public ResponseEntity<String> pause() {
    return post("/internal/pipeline-control/pause");
  }

  public ResponseEntity<String> resume() {
    return post("/internal/pipeline-control/resume");
  }

  private ResponseEntity<String> get(String path) {
    try {
      ResponseEntity<String> response = restClient
        .get()
        .uri(URI.create(aiServiceUrlResolver.buildUrl(path)))
        .accept(MediaType.APPLICATION_JSON)
        .retrieve()
        .toEntity(String.class);

      return withResponseHeaders(response);
    } catch (RestClientResponseException exception) {
      return withErrorHeaders(exception);
    } catch (ResourceAccessException exception) {
      throw new ResponseStatusException(
        HttpStatus.BAD_GATEWAY,
        "AI service is not reachable.",
        exception
      );
    }
  }

  private ResponseEntity<String> post(String path) {
    try {
      ResponseEntity<String> response = restClient
        .post()
        .uri(URI.create(aiServiceUrlResolver.buildUrl(path)))
        .accept(MediaType.APPLICATION_JSON)
        .retrieve()
        .toEntity(String.class);

      return withResponseHeaders(response);
    } catch (RestClientResponseException exception) {
      return withErrorHeaders(exception);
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
    headers.setContentType(
      contentType != null ? contentType : MediaType.APPLICATION_JSON
    );
    headers.setCacheControl("no-store");

    return ResponseEntity.status(response.getStatusCode())
      .headers(headers)
      .body(response.getBody());
  }

  private ResponseEntity<String> withErrorHeaders(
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

    return ResponseEntity.status(exception.getStatusCode())
      .headers(headers)
      .body(exception.getResponseBodyAsString());
  }
}
