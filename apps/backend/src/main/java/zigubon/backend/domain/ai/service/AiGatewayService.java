package zigubon.backend.domain.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import zigubon.backend.domain.ai.dto.request.AiChatIntentRequest;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse;
import zigubon.backend.domain.ai.exception.AiErrorCode;
import zigubon.backend.global.ai.AiServiceUrlResolver;
import zigubon.backend.global.exception.BusinessException;

@Slf4j
@Service
public class AiGatewayService {

  private static final String REQUEST_TYPE_CHAT_INTENT = "CHAT_INTENT_PARSE";

  private final RestClient restClient;
  private final ObjectMapper objectMapper;
  private final AiServiceUrlResolver aiServiceUrlResolver;

  public AiGatewayService(
    RestClient.Builder restClientBuilder,
    ObjectMapper objectMapper,
    AiServiceUrlResolver aiServiceUrlResolver,
    @Value("${app.ai.timeout-millis:10000}") int timeoutMillis
  ) {
    SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
    requestFactory.setConnectTimeout(Duration.ofMillis(timeoutMillis));
    requestFactory.setReadTimeout(Duration.ofMillis(timeoutMillis));

    this.restClient = restClientBuilder.requestFactory(requestFactory).build();
    this.objectMapper = objectMapper;
    this.aiServiceUrlResolver = aiServiceUrlResolver;
  }

  public AiChatIntentResponse parseChatIntent(
    AiChatIntentRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload.message() == null || payload.message().isBlank()) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "message is required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, "anonymous");
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} messageLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_CHAT_INTENT,
      normalizedTraceId,
      payload.message().length()
    );

    try {
      String responseBody = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/intent-parse"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header("x-request-id", normalizedRequestId)
        .header("x-chatbot-trace-id", normalizedTraceId)
        .header("x-user-id", normalizedUserId)
        .header("x-ai-request-type", REQUEST_TYPE_CHAT_INTENT)
        .body(new AiChatIntentRequest(payload.message(), payload.normalizedContext()))
        .retrieve()
        .body(String.class);

      if (responseBody == null || responseBody.isBlank()) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      AiChatIntentResponse response = objectMapper.readValue(
        responseBody,
        AiChatIntentResponse.class
      );

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success confidence={} fallback={} elapsedMs={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_INTENT,
        normalizedTraceId,
        response.confidence(),
        response.fallback_recommended(),
        System.currentTimeMillis() - startedAt
      );

      return response;
    } catch (JsonProcessingException exception) {
      log.warn(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=invalid_response elapsedMs={} error={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_INTENT,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getOriginalMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
    } catch (RestClientResponseException exception) {
      log.warn(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=upstream_error status={} elapsedMs={} error={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_INTENT,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        "AI service returned status %s.".formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result={} elapsedMs={} error={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_INTENT,
        normalizedTraceId,
        timeout ? "timeout" : "connection_error",
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(
        timeout
          ? AiErrorCode.AI_UPSTREAM_TIMEOUT
          : AiErrorCode.AI_UPSTREAM_UNAVAILABLE
      );
    } catch (RestClientException exception) {
      log.warn(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=rest_client_error elapsedMs={} error={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_INTENT,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  private String normalizeOrDefault(String value, String defaultValue) {
    if (value == null) {
      return defaultValue;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? defaultValue : normalized;
  }

  private boolean isTimeout(ResourceAccessException exception) {
    Throwable current = exception;
    while (current != null) {
      String message = current.getMessage();
      if (message != null && message.toLowerCase().contains("timed out")) {
        return true;
      }
      current = current.getCause();
    }
    return false;
  }

  private String summarizeErrorMessage(String value) {
    if (value == null) {
      return "-";
    }

    String normalized = value.replaceAll("\\s+", " ").trim();
    if (normalized.isEmpty()) {
      return "-";
    }

    return normalized.length() > 180
      ? normalized.substring(0, 180) + "..."
      : normalized;
  }
}
