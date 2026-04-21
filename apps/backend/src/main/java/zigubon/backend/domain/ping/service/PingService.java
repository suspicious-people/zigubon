package zigubon.backend.domain.ping.service;

import zigubon.backend.domain.ping.dto.response.AiPingResponse;
import zigubon.backend.domain.ping.dto.response.PingResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.Map;

@Service
public class PingService {

    private final RestClient restClient;
    private final String aiServiceBaseUrl;

    public PingService(
            RestClient.Builder restClientBuilder,
            @Value("${AI_SERVICE_BASE_URL:http://localhost:8000}") String aiServiceBaseUrl
    ) {
        this.restClient = restClientBuilder.build();
        this.aiServiceBaseUrl = aiServiceBaseUrl;
    }

    public PingResponse ping() {
        return new PingResponse("pong", Instant.now().toString());
    }

    public AiPingResponse pingAi() {
        String checkedAt = Instant.now().toString();

        try {
            String healthUrl = String.format("%s/health", aiServiceBaseUrl.replaceAll("/+$", ""));
            ResponseEntity<Map> response = restClient.get()
                    .uri(healthUrl)
                    .retrieve()
                    .toEntity(Map.class);

            Map<?, ?> body = response.getBody();
            String aiStatus = body != null && body.get("status") != null ? String.valueOf(body.get("status")) : "unknown";
            String aiService = body != null && body.get("service") != null ? String.valueOf(body.get("service")) : "ai-service";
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
                    e.getClass().getSimpleName() + ": " + (e.getMessage() != null ? e.getMessage() : "request failed"),
                    checkedAt
            );
        }
    }
}
