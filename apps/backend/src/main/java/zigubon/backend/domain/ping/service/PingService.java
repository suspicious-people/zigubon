package zigubon.backend.domain.ping.service;

import java.time.Instant;
import java.util.Map;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import zigubon.backend.domain.ping.dto.response.AiPingResponse;
import zigubon.backend.domain.ping.dto.response.PingResponse;
import zigubon.backend.global.ai.AiServiceUrlResolver;

@Service
public class PingService {

  private final RestClient restClient;
  private final AiServiceUrlResolver aiServiceUrlResolver;

  public PingService(
    RestClient.Builder restClientBuilder,
    AiServiceUrlResolver aiServiceUrlResolver
  ) {
    this.restClient = restClientBuilder.build();
    this.aiServiceUrlResolver = aiServiceUrlResolver;
  }

  public PingResponse ping() {
    return new PingResponse("pong", Instant.now().toString());
  }

  public AiPingResponse pingAi() {
    String checkedAt = Instant.now().toString();

    try {
      String healthUrl = aiServiceUrlResolver.buildUrl("/health");
      ResponseEntity<Map<String, Object>> response = restClient
        .get()
        .uri(healthUrl)
        .retrieve()
        .toEntity(new ParameterizedTypeReference<Map<String, Object>>() {});

      Map<String, Object> body = response.getBody();
      String aiStatus =
        body != null && body.get("status") != null
          ? String.valueOf(body.get("status"))
          : "unknown";
      String aiService =
        body != null && body.get("service") != null
          ? String.valueOf(body.get("service"))
          : "ai-service";
      boolean reachable = response.getStatusCode().is2xxSuccessful();

      return new AiPingResponse(
        reachable,
        response.getStatusCode().value(),
        aiStatus,
        aiService,
        reachable ? "ok" : "non-2xx response",
        checkedAt
      );
    } catch (Exception e) {
      return new AiPingResponse(
        false,
        null,
        "unreachable",
        "ai-service",
        e.getClass().getSimpleName() +
          ": " +
          (e.getMessage() != null ? e.getMessage() : "request failed"),
        checkedAt
      );
    }
  }
}
