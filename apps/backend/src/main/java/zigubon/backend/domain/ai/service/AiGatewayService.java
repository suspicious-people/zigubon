package zigubon.backend.domain.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import zigubon.backend.domain.ai.dto.request.AiChatIntentRequest;
import zigubon.backend.domain.ai.dto.request.AiChatSpeechRequest;
import zigubon.backend.domain.ai.dto.request.AiCompanyContextDraftRequest;
import zigubon.backend.domain.ai.dto.request.AiGeneralQaRequest;
import zigubon.backend.domain.ai.dto.request.AiIssueRelatedVideosRequest;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryImpactRequest;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryImpactSelectionRequest;
import zigubon.backend.domain.ai.dto.request.AiIssueCountryPerspectiveRequest;
import zigubon.backend.domain.ai.dto.request.AiNewsSummaryRequest;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueRecommendationReasonRequest;
import zigubon.backend.domain.ai.dto.request.AiPersonalizedIssueSummaryRequest;
import zigubon.backend.domain.ai.dto.request.AiTextEmbeddingBatchRequest;
import zigubon.backend.domain.ai.dto.request.AiTextEmbeddingRequest;
import zigubon.backend.domain.ai.dto.request.AiWeatherQaRequest;
import zigubon.backend.domain.ai.dto.request.AiWeatherSpeechSummaryRequest;
import zigubon.backend.domain.ai.dto.response.AiArticleTitleTranslationRequestResponse;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse;
import zigubon.backend.domain.ai.dto.response.AiGeneralQaResponse;
import zigubon.backend.domain.ai.dto.response.AiIssueRelatedVideosResponse;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryImpactResponse;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryImpactSelectionResponse;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryPerspectiveResponse;
import zigubon.backend.domain.ai.dto.response.AiNewsSummaryResponse;
import zigubon.backend.domain.ai.dto.response.AiPersonalizedIssueRecommendationReasonResponse;
import zigubon.backend.domain.ai.dto.response.AiPersonalizedIssueSummaryResponse;
import zigubon.backend.domain.ai.dto.response.AiTextEmbeddingBatchResponse;
import zigubon.backend.domain.ai.dto.response.AiTextEmbeddingResponse;
import zigubon.backend.domain.ai.dto.response.AiWeatherQaResponse;
import zigubon.backend.domain.ai.dto.response.AiWeatherSpeechSummaryResponse;
import zigubon.backend.domain.ai.entity.TtsAudioCache;
import zigubon.backend.domain.ai.exception.AiErrorCode;
import zigubon.backend.domain.ai.repository.TtsAudioCacheRepository;
import zigubon.backend.domain.issue.exception.IssueFeedErrorCode;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse;
import zigubon.backend.global.ai.AiServiceUrlResolver;
import zigubon.backend.global.exception.BusinessException;
import zigubon.backend.global.storage.R2StorageService;

@Slf4j
@Service
public class AiGatewayService {

  private static final String REQUEST_TYPE_CHAT_INTENT = "CHAT_INTENT_PARSE";
  private static final String REQUEST_TYPE_CHAT_TTS = "CHAT_TTS";
  private static final String REQUEST_TYPE_WEATHER_SPEECH_SUMMARY =
    "WEATHER_SPEECH_SUMMARY";
  private static final String REQUEST_TYPE_NEWS_SUMMARY = "NEWS_SUMMARY";
  private static final String REQUEST_TYPE_WEATHER_QA = "WEATHER_QA";
  private static final String REQUEST_TYPE_GENERAL_QA = "GENERAL_QA";
  private static final String REQUEST_TYPE_ISSUE_RELATED_VIDEOS =
    "ISSUE_RELATED_VIDEOS";
  private static final String REQUEST_TYPE_ISSUE_COUNTRY_IMPACT =
    "ISSUE_COUNTRY_IMPACT";
  private static final String REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION =
    "ISSUE_COUNTRY_IMPACT_SELECTION";
  private static final String REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE =
    "ISSUE_COUNTRY_PERSPECTIVE";
  private static final String REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY =
    "PERSONALIZED_ISSUE_SUMMARY";
  private static final String REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS =
    "PERSONALIZED_RECOMMENDATION_REASONS";
  private static final String REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION =
    "ARTICLE_TITLE_TRANSLATION";
  private static final String REQUEST_TYPE_TEXT_EMBEDDING = "TEXT_EMBEDDING";
  private static final String REQUEST_TYPE_TEXT_EMBEDDING_BATCH =
    "TEXT_EMBEDDING_BATCH";
  private static final String REQUEST_TYPE_COMPANY_CONTEXT_DRAFT =
    "COMPANY_CONTEXT_DRAFT";
  private static final int TEXT_EMBEDDING_DIMENSION = 1024;
  private static final int MAX_TEXT_EMBEDDING_INPUT_CHARS = 6000;
  private static final int MAX_TEXT_EMBEDDING_BATCH_SIZE = 32;
  private static final int MAX_TEXT_EMBEDDING_BATCH_ITEM_CHARS = 600;
  private static final String TTS_CACHE_MODEL_SCOPE = "ai-service";
  private static final String TTS_CACHE_VOICE_SCOPE = "ai-service";
  private static final String TTS_CACHE_RESPONSE_FORMAT_SCOPE = "ai-service";
  private static final String DEFAULT_USER_ID = "anonymous";
  private static final int DEFAULT_LONG_TIMEOUT_MILLIS = 60000;

  private static final String HEADER_REQUEST_ID = "x-request-id";
  private static final String HEADER_TRACE_ID = "x-chatbot-trace-id";
  private static final String HEADER_USER_ID = "x-user-id";
  private static final String HEADER_AI_REQUEST_TYPE = "x-ai-request-type";

  private static final String LOG_UPSTREAM_ERROR = "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=upstream_error status={} elapsedMs={} error={}";
  private static final String ERR_UPSTREAM_STATUS = "AI service returned status %s.";
  private static final String LOG_CONNECTION_ERROR = "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result={} elapsedMs={} error={}";
  private static final String RESULT_TIMEOUT = "timeout";
  private static final String RESULT_CONNECTION_ERROR = "connection_error";
  private static final String LOG_REST_CLIENT_ERROR = "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=rest_client_error elapsedMs={} error={}";

  private final RestClient restClient;
  private final RestClient longTimeoutRestClient;
  private final ObjectMapper objectMapper;
  private final AiServiceUrlResolver aiServiceUrlResolver;
  private final TtsAudioCacheRepository ttsAudioCacheRepository;
  private final R2StorageService r2StorageService;
  private final TtsVoicePreferenceService ttsVoicePreferenceService;
  private final boolean ttsCacheEnabled;
  private final String ttsCacheVersion;
  private final String ttsDefaultInstructions;

  public AiGatewayService(
    RestClient.Builder restClientBuilder,
    ObjectMapper objectMapper,
    AiServiceUrlResolver aiServiceUrlResolver,
    TtsAudioCacheRepository ttsAudioCacheRepository,
    ObjectProvider<R2StorageService> r2StorageServiceProvider,
    TtsVoicePreferenceService ttsVoicePreferenceService,
    @Value("${app.ai.timeout-millis:30000}") int timeoutMillis,
    @Value("${app.ai.long-timeout-millis:60000}") int longTimeoutMillis,
    @Value("${app.ai.tts.cache-enabled:true}") boolean ttsCacheEnabled,
    @Value("${app.ai.tts.cache-version:v2}") String ttsCacheVersion,
    @Value("${app.ai.tts.default-instructions:}") String ttsDefaultInstructions
  ) {
    SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
    requestFactory.setConnectTimeout(Duration.ofMillis(timeoutMillis));
    requestFactory.setReadTimeout(Duration.ofMillis(timeoutMillis));
    int effectiveLongTimeoutMillis = Math.max(
      longTimeoutMillis,
      DEFAULT_LONG_TIMEOUT_MILLIS
    );
    SimpleClientHttpRequestFactory longRequestFactory = new SimpleClientHttpRequestFactory();
    longRequestFactory.setConnectTimeout(Duration.ofMillis(timeoutMillis));
    longRequestFactory.setReadTimeout(Duration.ofMillis(effectiveLongTimeoutMillis));

    this.restClient = restClientBuilder.requestFactory(requestFactory).build();
    this.longTimeoutRestClient =
      restClientBuilder.requestFactory(longRequestFactory).build();
    this.objectMapper = objectMapper;
    this.aiServiceUrlResolver = aiServiceUrlResolver;
    this.ttsAudioCacheRepository = ttsAudioCacheRepository;
    this.r2StorageService = r2StorageServiceProvider.getIfAvailable();
    this.ttsVoicePreferenceService = ttsVoicePreferenceService;
    this.ttsCacheEnabled = ttsCacheEnabled;
    this.ttsCacheVersion = normalizeOrDefault(ttsCacheVersion, "v2");
    this.ttsDefaultInstructions = normalizeNullable(ttsDefaultInstructions);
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
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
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
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_CHAT_INTENT)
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
        LOG_UPSTREAM_ERROR,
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
        ERR_UPSTREAM_STATUS.formatted(exception.getStatusCode().value())
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_INTENT,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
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

  public ResponseEntity<byte[]> synthesizeChatSpeech(
    AiChatSpeechRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload.input() == null || payload.input().isBlank()) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "input is required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} inputLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_CHAT_TTS,
      normalizedTraceId,
      payload.input().length()
    );

    String resolvedVoice = ttsVoicePreferenceService.resolveSpeechVoice(
      payload.voice(),
      userId
    );
    AiChatSpeechRequest effectivePayload = new AiChatSpeechRequest(
      payload.input(),
      resolvedVoice,
      payload.instructions()
    );
    TtsCacheRequest cacheRequest = buildTtsCacheRequest(effectivePayload);
    Optional<ResponseEntity<byte[]>> cachedResponse = readCachedSpeech(
      cacheRequest,
      normalizedRequestId,
      normalizedUserId,
      normalizedTraceId,
      startedAt
    );
    if (cachedResponse.isPresent()) {
      return cachedResponse.get();
    }

    try {
      ResponseEntity<byte[]> response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/speech"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.valueOf(cacheRequest.contentType()), MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_CHAT_TTS)
        .body(cacheRequest.toSpeechRequest())
        .retrieve()
        .toEntity(byte[].class);

      byte[] responseBody = response.getBody();
      if (responseBody == null || responseBody.length == 0) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      MediaType contentType = response
        .getHeaders()
        .getContentType();
      String responseContentType = contentType == null
        ? cacheRequest.contentType()
        : contentType.toString();

      writeCachedSpeech(
        cacheRequest,
        responseBody,
        responseContentType,
        normalizedTraceId
      );

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success bytes={} elapsedMs={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_TTS,
        normalizedTraceId,
        responseBody.length,
        System.currentTimeMillis() - startedAt
      );

      return buildAudioResponse(responseBody, responseContentType);
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_TTS,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_TTS,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_CHAT_TTS,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiWeatherSpeechSummaryResponse summarizeWeatherSpeech(
    WeatherTodayResponse weather,
    String requestId,
    String traceId,
    String userId
  ) {
    if (weather == null) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "weather is required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();
    String locationName = weather.location() == null
      ? "-"
      : normalizeOrDefault(weather.location().name(), weather.location().country());

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} location={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_WEATHER_SPEECH_SUMMARY,
      normalizedTraceId,
      locationName
    );

    try {
      AiWeatherSpeechSummaryResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/weather-speech-summary"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_WEATHER_SPEECH_SUMMARY)
        .body(new AiWeatherSpeechSummaryRequest(weather))
        .retrieve()
        .body(AiWeatherSpeechSummaryResponse.class);

      if (
        response == null ||
        response.speechText() == null ||
        response.speechText().isBlank()
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} speechLength={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_SPEECH_SUMMARY,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.speechText().length()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_SPEECH_SUMMARY,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_SPEECH_SUMMARY,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_SPEECH_SUMMARY,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiWeatherQaResponse answerWeatherQuestion(
    AiWeatherQaRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload.question() == null || payload.question().isBlank()) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "question is required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} questionLength={} hasWeather={} hasComparison={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_WEATHER_QA,
      normalizedTraceId,
      payload.question().length(),
      payload.weather() != null,
      payload.comparisonWeather() != null
    );

    try {
      AiWeatherQaResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/weather-qa"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_WEATHER_QA)
        .body(payload)
        .retrieve()
        .body(AiWeatherQaResponse.class);

      if (
        response == null ||
        response.answerText() == null ||
        response.answerText().isBlank()
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} answerLength={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_QA,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.answerText().length()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_QA,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_QA,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_WEATHER_QA,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiGeneralQaResponse answerGeneralQuestion(
    AiGeneralQaRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload.question() == null || payload.question().isBlank()) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "question is required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} questionLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_GENERAL_QA,
      normalizedTraceId,
      payload.question().length()
    );

    try {
      AiGeneralQaResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/general-qa"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_GENERAL_QA)
        .body(payload)
        .retrieve()
        .body(AiGeneralQaResponse.class);

      if (
        response == null ||
        response.answerText() == null ||
        response.answerText().isBlank()
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} answerLength={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_GENERAL_QA,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.answerText().length()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_GENERAL_QA,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_GENERAL_QA,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_GENERAL_QA,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiIssueRelatedVideosResponse findIssueRelatedVideos(
    AiIssueRelatedVideosRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload == null || payload.issueTitle() == null || payload.issueTitle().isBlank()) {
      return AiIssueRelatedVideosResponse.empty();
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} issueId={} titleLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_ISSUE_RELATED_VIDEOS,
      normalizedTraceId,
      payload.issueId(),
      payload.issueTitle().length()
    );

    try {
      AiIssueRelatedVideosResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/issue-related-videos"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_ISSUE_RELATED_VIDEOS)
        .body(payload)
        .retrieve()
        .body(AiIssueRelatedVideosResponse.class);

      if (response == null) {
        return AiIssueRelatedVideosResponse.empty();
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} videos={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_RELATED_VIDEOS,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.videos().size()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_RELATED_VIDEOS,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      return AiIssueRelatedVideosResponse.empty();
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_RELATED_VIDEOS,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiIssueRelatedVideosResponse.empty();
    } catch (RestClientException exception) {
      log.warn(
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_RELATED_VIDEOS,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiIssueRelatedVideosResponse.empty();
    }
  }

  public AiIssueCountryPerspectiveResponse answerIssueCountryPerspective(
    AiIssueCountryPerspectiveRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    String fallbackMessage = "해당 국가 관점의 외부 검색 근거를 지금 확인하지 못했습니다.";
    if (
      payload == null ||
      payload.issueTitle() == null ||
      payload.issueTitle().isBlank() ||
      payload.targetCountry() == null ||
      payload.targetCountry().code() == null ||
      payload.targetCountry().code().isBlank()
    ) {
      return AiIssueCountryPerspectiveResponse.empty(fallbackMessage);
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} issueId={} targetCountry={} titleLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE,
      normalizedTraceId,
      payload.issueId(),
      payload.targetCountry().code(),
      payload.issueTitle().length()
    );

    try {
      AiIssueCountryPerspectiveResponse response = longTimeoutRestClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/chat/issue-country-perspective"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE)
        .body(payload)
        .retrieve()
        .body(AiIssueCountryPerspectiveResponse.class);

      if (
        response == null ||
        response.answerText() == null ||
        response.answerText().isBlank()
      ) {
        return AiIssueCountryPerspectiveResponse.empty(fallbackMessage);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} sources={} answerLength={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.sources().size(),
        response.answerText().length()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      return AiIssueCountryPerspectiveResponse.empty(fallbackMessage);
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiIssueCountryPerspectiveResponse.empty(fallbackMessage);
    } catch (RestClientException exception) {
      log.warn(
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_PERSPECTIVE,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiIssueCountryPerspectiveResponse.empty(fallbackMessage);
    }
  }

  public AiIssueCountryImpactResponse generateIssueCountryImpact(
    AiIssueCountryImpactRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (
      payload == null ||
      payload.issue_title() == null ||
      payload.issue_title().isBlank() ||
      payload.country() == null ||
      payload.country().code() == null ||
      payload.country().code().isBlank()
    ) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "issue_title and country are required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} countryCode={} issueTitleLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_ISSUE_COUNTRY_IMPACT,
      normalizedTraceId,
      payload.country().code(),
      payload.issue_title().length()
    );

    try {
      AiIssueCountryImpactResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/issues/country-impact"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_ISSUE_COUNTRY_IMPACT)
        .body(payload)
        .retrieve()
        .body(AiIssueCountryImpactResponse.class);

      if (
        response == null ||
        response.description() == null ||
        response.description().isBlank()
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success countryCode={} elapsedMs={} descriptionLength={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT,
        normalizedTraceId,
        payload.country().code(),
        System.currentTimeMillis() - startedAt,
        response.description().length()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(exception.getStatusCode().value())
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiIssueCountryImpactSelectionResponse selectIssueCountryImpacts(
    AiIssueCountryImpactSelectionRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (
      payload == null ||
      payload.issue_title() == null ||
      payload.issue_title().isBlank() ||
      payload.candidate_countries() == null ||
      payload.candidate_countries().isEmpty()
    ) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "issue_title and candidate_countries are required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} issueTitleLength={} articleCount={} candidateCount={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION,
      normalizedTraceId,
      payload.issue_title().length(),
      payload.articles() == null ? 0 : payload.articles().size(),
      payload.candidate_countries().size()
    );

    try {
      AiIssueCountryImpactSelectionResponse response = longTimeoutRestClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/issues/country-impact-selection"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(
          HEADER_AI_REQUEST_TYPE,
          REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION
        )
        .body(payload)
        .retrieve()
        .body(AiIssueCountryImpactSelectionResponse.class);

      if (response == null || response.countries() == null) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} countryCount={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.countries().size()
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(exception.getStatusCode().value())
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ISSUE_COUNTRY_IMPACT_SELECTION,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public Optional<AiArticleTitleTranslationRequestResponse> requestArticleTitleTranslation(
    UUID articleId,
    String requestId,
    String traceId,
    String userId
  ) {
    if (articleId == null) {
      return Optional.empty();
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} articleId={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION,
      normalizedTraceId,
      articleId
    );

    try {
      AiArticleTitleTranslationRequestResponse response = restClient
        .post()
        .uri(
          aiServiceUrlResolver.buildUrl(
            "/articles/%s/title-translation/request".formatted(articleId)
          )
        )
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(
          HEADER_AI_REQUEST_TYPE,
          REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION
        )
        .body("{}")
        .retrieve()
        .body(AiArticleTitleTranslationRequestResponse.class);

      if (response == null) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success articleId={} previousStatus={} nextStatus={} jobCreated={} duplicatePrevented={} retryable={} elapsedMs={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION,
        normalizedTraceId,
        articleId,
        response.previous_status(),
        response.next_status(),
        response.job_created(),
        response.duplicate_prevented(),
        response.retryable(),
        System.currentTimeMillis() - startedAt
      );

      return Optional.of(response);
    } catch (RestClientResponseException exception) {
      if (exception.getStatusCode().value() == 404) {
        log.info(
          "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=not_found articleId={} elapsedMs={}",
          normalizedRequestId,
          normalizedUserId,
          REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION,
          normalizedTraceId,
          articleId,
          System.currentTimeMillis() - startedAt
        );
        return Optional.empty();
      }

      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(exception.getStatusCode().value())
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_ARTICLE_TITLE_TRANSLATION,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiNewsSummaryResponse summarizeNewsIssue(
    AiNewsSummaryRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (
      payload == null ||
      payload.issue_id() == null ||
      payload.issue_id().isBlank() ||
      payload.title() == null ||
      payload.title().isBlank() ||
      payload.articles() == null ||
      payload.articles().isEmpty()
    ) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "issue_id, title, and articles are required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} issueId={} issueType={} articles={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_NEWS_SUMMARY,
      normalizedTraceId,
      payload.issue_id(),
      payload.issue_type(),
      payload.articles().size()
    );

    try {
      AiNewsSummaryResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/summaries/news"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_NEWS_SUMMARY)
        .body(payload)
        .retrieve()
        .body(AiNewsSummaryResponse.class);

      if (
        response == null ||
        response.summary_ko() == null ||
        response.summary_ko().isBlank() ||
        response.background_ko() == null ||
        response.background_ko().isBlank()
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success issueId={} elapsedMs={} summaryLength={} warnings={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_NEWS_SUMMARY,
        normalizedTraceId,
        payload.issue_id(),
        System.currentTimeMillis() - startedAt,
        response.summary_ko().length(),
        response.warnings() == null ? "-" : String.join(",", response.warnings())
      );

      return response;
    } catch (RestClientResponseException exception) {
      String responseBody = exception.getResponseBodyAsString();
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_NEWS_SUMMARY,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(responseBody)
      );
      if (isSummaryRelevanceRejected(responseBody)) {
        throw new BusinessException(
          IssueFeedErrorCode.ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND
        );
      }
      throw new BusinessException(
        resolveAiUpstreamErrorCode(exception),
        ERR_UPSTREAM_STATUS.formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_NEWS_SUMMARY,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_NEWS_SUMMARY,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  private boolean isSummaryRelevanceRejected(String responseBody) {
    return (
      responseBody != null &&
      responseBody.contains(
        "LLM relevance validation rejected all source articles"
      )
    );
  }

  private AiErrorCode resolveAiUpstreamErrorCode(
    RestClientResponseException exception
  ) {
    int status = exception.getStatusCode().value();
    if (status == 400) {
      return AiErrorCode.AI_BAD_REQUEST;
    }
    if (status == 502) {
      return AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE;
    }
    if (status == 503) {
      return AiErrorCode.AI_UPSTREAM_UNAVAILABLE;
    }
    if (status == 504) {
      return AiErrorCode.AI_UPSTREAM_TIMEOUT;
    }
    return AiErrorCode.AI_UPSTREAM_ERROR;
  }

  public AiPersonalizedIssueSummaryResponse generatePersonalizedIssueSummary(
    AiPersonalizedIssueSummaryRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (
      payload == null ||
      payload.issue() == null ||
      payload.issue().issue_id() == null ||
      payload.issue().issue_id().isBlank() ||
      payload.issue().title_ko() == null ||
      payload.issue().title_ko().isBlank() ||
      (payload.user_profile() == null && payload.persona() == null)
    ) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "issue, title_ko, and persona are required."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} issueId={} issueType={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY,
      normalizedTraceId,
      payload.issue().issue_id(),
      payload.issue().issue_type()
    );

    try {
      AiPersonalizedIssueSummaryResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/issues/personalized-summary"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(
          HEADER_AI_REQUEST_TYPE,
          REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY
        )
        .body(payload)
        .retrieve()
        .body(AiPersonalizedIssueSummaryResponse.class);

      if (
        response == null ||
        response.content() == null ||
        response.content().isBlank()
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success issueId={} elapsedMs={} contentLength={} source={} warnings={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY,
        normalizedTraceId,
        payload.issue().issue_id(),
        System.currentTimeMillis() - startedAt,
        response.content().length(),
        normalizeOrDefault(response.source(), "-"),
        response.warnings() == null ? "-" : String.join(",", response.warnings())
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(
            exception.getStatusCode().value()
          )
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_ISSUE_SUMMARY,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiPersonalizedIssueRecommendationReasonResponse generatePersonalizedRecommendationReasons(
    AiPersonalizedIssueRecommendationReasonRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload == null || payload.persona() == null || payload.issues().isEmpty()) {
      return AiPersonalizedIssueRecommendationReasonResponse.empty();
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} personaId={} issueCount={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS,
      normalizedTraceId,
      payload.persona().persona_id(),
      payload.issues().size()
    );

    try {
      AiPersonalizedIssueRecommendationReasonResponse response = restClient
        .post()
        .uri(
          aiServiceUrlResolver.buildUrl(
            "/issues/personalized-recommendation-reasons"
          )
        )
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(
          HEADER_AI_REQUEST_TYPE,
          REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS
        )
        .body(payload)
        .retrieve()
        .body(AiPersonalizedIssueRecommendationReasonResponse.class);

      if (response == null || response.reasons().isEmpty()) {
        return AiPersonalizedIssueRecommendationReasonResponse.empty();
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} reasons={} source={} warnings={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.reasons().size(),
        normalizeOrDefault(response.source(), "-"),
        response.warnings() == null ? "-" : String.join(",", response.warnings())
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      return AiPersonalizedIssueRecommendationReasonResponse.empty();
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiPersonalizedIssueRecommendationReasonResponse.empty();
    } catch (RestClientException exception) {
      log.warn(
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_PERSONALIZED_RECOMMENDATION_REASONS,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiPersonalizedIssueRecommendationReasonResponse.empty();
    }
  }

  public AiCompanyContextDraftResponse generateCompanyContextDraft(
    AiCompanyContextDraftRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    String companyName = payload == null ? null : payload.companyName();
    String fallbackWarning = "회사 정보 검색 초안을 생성하지 못했습니다. 회사 설명을 직접 검토해 주세요.";
    if (companyName == null || companyName.isBlank()) {
      return AiCompanyContextDraftResponse.fallback("회사", "회사명이 필요합니다.");
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} companyNameLength={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_COMPANY_CONTEXT_DRAFT,
      normalizedTraceId,
      companyName.trim().length()
    );

    try {
      AiCompanyContextDraftResponse response = longTimeoutRestClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/personas/company-context/draft"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_COMPANY_CONTEXT_DRAFT)
        .body(new AiCompanyContextDraftRequest(companyName.trim(), payload.keywordCatalog()))
        .retrieve()
        .body(AiCompanyContextDraftResponse.class);

      if (
        response == null ||
        response.companyContext() == null ||
        response.companyContext().isBlank()
      ) {
        return AiCompanyContextDraftResponse.fallback(
          companyName,
          fallbackWarning
        );
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} sources={} contextLength={} warnings={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_COMPANY_CONTEXT_DRAFT,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.sources().size(),
        response.companyContext().length(),
        response.warnings() == null ? "-" : String.join(",", response.warnings())
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_COMPANY_CONTEXT_DRAFT,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      return AiCompanyContextDraftResponse.fallback(companyName, fallbackWarning);
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_COMPANY_CONTEXT_DRAFT,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiCompanyContextDraftResponse.fallback(companyName, fallbackWarning);
    } catch (RestClientException exception) {
      log.warn(
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_COMPANY_CONTEXT_DRAFT,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      return AiCompanyContextDraftResponse.fallback(companyName, fallbackWarning);
    }
  }

  public AiTextEmbeddingResponse createTextEmbedding(
    AiTextEmbeddingRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload == null || payload.text() == null || payload.text().isBlank()) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "text is required."
      );
    }
    if (payload.text().length() > MAX_TEXT_EMBEDDING_INPUT_CHARS) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "text is too long."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} textLength={} model={} version={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_TEXT_EMBEDDING,
      normalizedTraceId,
      payload.text().length(),
      payload.embedding_model(),
      payload.embedding_version()
    );

    try {
      AiTextEmbeddingResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/embeddings/text"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_TEXT_EMBEDDING)
        .body(payload)
        .retrieve()
        .body(AiTextEmbeddingResponse.class);

      if (
        response == null ||
        response.embedding() == null ||
        response.dimension() == null ||
        response.dimension() != TEXT_EMBEDDING_DIMENSION ||
        response.embedding().size() != TEXT_EMBEDDING_DIMENSION
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} dimension={} model={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.dimension(),
        normalizeOrDefault(response.model(), "-")
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(exception.getStatusCode().value())
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  public AiTextEmbeddingBatchResponse createTextEmbeddingBatch(
    AiTextEmbeddingBatchRequest payload,
    String requestId,
    String traceId,
    String userId
  ) {
    if (payload == null || payload.texts() == null || payload.texts().isEmpty()) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "texts are required."
      );
    }
    if (payload.texts().size() > MAX_TEXT_EMBEDDING_BATCH_SIZE) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "too many texts."
      );
    }
    if (
      payload.texts().stream().anyMatch(text ->
        text == null ||
        text.isBlank() ||
        text.length() > MAX_TEXT_EMBEDDING_BATCH_ITEM_CHARS
      )
    ) {
      throw new BusinessException(
        AiErrorCode.AI_BAD_REQUEST,
        "invalid batch text."
      );
    }

    String normalizedRequestId = normalizeOrDefault(
      requestId,
      "ai-" + UUID.randomUUID()
    );
    String normalizedTraceId = normalizeOrDefault(traceId, normalizedRequestId);
    String normalizedUserId = normalizeOrDefault(userId, DEFAULT_USER_ID);
    long startedAt = System.currentTimeMillis();

    log.info(
      "[ai-gateway] request_received requestId={} userId={} requestType={} traceId={} textCount={} model={} version={}",
      normalizedRequestId,
      normalizedUserId,
      REQUEST_TYPE_TEXT_EMBEDDING_BATCH,
      normalizedTraceId,
      payload.texts().size(),
      payload.embedding_model(),
      payload.embedding_version()
    );

    try {
      AiTextEmbeddingBatchResponse response = restClient
        .post()
        .uri(aiServiceUrlResolver.buildUrl("/embeddings/batch"))
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON)
        .header(HEADER_REQUEST_ID, normalizedRequestId)
        .header(HEADER_TRACE_ID, normalizedTraceId)
        .header(HEADER_USER_ID, normalizedUserId)
        .header(HEADER_AI_REQUEST_TYPE, REQUEST_TYPE_TEXT_EMBEDDING_BATCH)
        .body(payload)
        .retrieve()
        .body(AiTextEmbeddingBatchResponse.class);

      if (
        response == null ||
        response.embeddings() == null ||
        response.dimension() == null ||
        response.dimension() != TEXT_EMBEDDING_DIMENSION ||
        response.embeddings().size() != payload.texts().size() ||
        response
          .embeddings()
          .stream()
          .anyMatch(embedding ->
            embedding == null || embedding.size() != TEXT_EMBEDDING_DIMENSION
          )
      ) {
        throw new BusinessException(AiErrorCode.AI_UPSTREAM_INVALID_RESPONSE);
      }

      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=success elapsedMs={} textCount={} dimension={} model={}",
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING_BATCH,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        response.embeddings().size(),
        response.dimension(),
        normalizeOrDefault(response.model(), "-")
      );

      return response;
    } catch (RestClientResponseException exception) {
      log.warn(
        LOG_UPSTREAM_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING_BATCH,
        normalizedTraceId,
        exception.getStatusCode().value(),
        System.currentTimeMillis() - startedAt,
        summarizeErrorMessage(exception.getResponseBodyAsString())
      );
      throw new BusinessException(
        AiErrorCode.AI_UPSTREAM_ERROR,
        ERR_UPSTREAM_STATUS.formatted(exception.getStatusCode().value())
      );
    } catch (ResourceAccessException exception) {
      boolean timeout = isTimeout(exception);
      log.warn(
        LOG_CONNECTION_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING_BATCH,
        normalizedTraceId,
        timeout ? RESULT_TIMEOUT : RESULT_CONNECTION_ERROR,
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
        LOG_REST_CLIENT_ERROR,
        normalizedRequestId,
        normalizedUserId,
        REQUEST_TYPE_TEXT_EMBEDDING_BATCH,
        normalizedTraceId,
        System.currentTimeMillis() - startedAt,
        exception.getMessage()
      );
      throw new BusinessException(AiErrorCode.AI_UPSTREAM_ERROR);
    }
  }

  private Optional<ResponseEntity<byte[]>> readCachedSpeech(
    TtsCacheRequest cacheRequest,
    String requestId,
    String userId,
    String traceId,
    long startedAt
  ) {
    if (!isTtsCacheAvailable()) {
      return Optional.empty();
    }

    Optional<TtsAudioCache> cached = ttsAudioCacheRepository.findByCacheKey(
      cacheRequest.cacheKey()
    );
    if (cached.isEmpty()) {
      log.info(
        "[ai-gateway] tts_cache_miss requestId={} userId={} traceId={} cacheKey={}",
        requestId,
        userId,
        traceId,
        cacheRequest.cacheKey()
      );
      return Optional.empty();
    }

    TtsAudioCache cache = cached.get();
    try {
      byte[] audio = r2StorageService.getObject(cache.getObjectKey());
      if (audio.length == 0) {
        return Optional.empty();
      }

      cache.increaseHitCount();
      ttsAudioCacheRepository.save(cache);
      log.info(
        "[ai-gateway] request_completed requestId={} userId={} requestType={} traceId={} result=tts_cache_hit cacheKey={} bytes={} elapsedMs={}",
        requestId,
        userId,
        REQUEST_TYPE_CHAT_TTS,
        traceId,
        cacheRequest.cacheKey(),
        audio.length,
        System.currentTimeMillis() - startedAt
      );

      return Optional.of(buildAudioResponse(audio, cache.getContentType()));
    } catch (Exception exception) {
      log.warn(
        "[ai-gateway] tts_cache_read_failed requestId={} userId={} traceId={} cacheKey={} objectKey={} error={}",
        requestId,
        userId,
        traceId,
        cacheRequest.cacheKey(),
        cache.getObjectKey(),
        exception.getClass().getSimpleName()
      );
      return Optional.empty();
    }
  }

  private void writeCachedSpeech(
    TtsCacheRequest cacheRequest,
    byte[] audio,
    String contentType,
    String traceId
  ) {
    if (!isTtsCacheAvailable()) {
      return;
    }

    try {
      r2StorageService.putObject(cacheRequest.objectKey(), audio, contentType);
      String fileUrl = r2StorageService.getPublicUrl(cacheRequest.objectKey());
      TtsAudioCache cache = TtsAudioCache.builder()
        .cacheKey(cacheRequest.cacheKey())
        .inputText(cacheRequest.inputText())
        .normalizedInput(cacheRequest.normalizedInput())
        .model(cacheRequest.model())
        .voice(cacheRequest.voice())
        .responseFormat(cacheRequest.responseFormat())
        .instructions(cacheRequest.instructions())
        .contentType(contentType)
        .objectKey(cacheRequest.objectKey())
        .fileUrl(fileUrl)
        .byteSize(audio.length)
        .build();
      ttsAudioCacheRepository.save(cache);
      log.info(
        "[ai-gateway] tts_cache_write_done traceId={} cacheKey={} objectKey={} bytes={}",
        traceId,
        cacheRequest.cacheKey(),
        cacheRequest.objectKey(),
        audio.length
      );
    } catch (DataIntegrityViolationException exception) {
      log.info(
        "[ai-gateway] tts_cache_write_skipped_duplicate traceId={} cacheKey={}",
        traceId,
        cacheRequest.cacheKey()
      );
    } catch (Exception exception) {
      log.warn(
        "[ai-gateway] tts_cache_write_failed traceId={} cacheKey={} error={}",
        traceId,
        cacheRequest.cacheKey(),
        exception.getClass().getSimpleName()
      );
    }
  }

  private boolean isTtsCacheAvailable() {
    return ttsCacheEnabled && r2StorageService != null;
  }

  private TtsCacheRequest buildTtsCacheRequest(AiChatSpeechRequest payload) {
    String inputText = payload.input().trim();
    String normalizedInput = normalizeCacheText(inputText);
    String voice = normalizeNullable(payload.voice());
    if (voice == null) {
      voice = TTS_CACHE_VOICE_SCOPE;
    }
    String instructions = normalizeNullable(payload.instructions());
    if (instructions == null) {
      instructions = ttsDefaultInstructions;
    }
    String cacheVoiceScope = resolveTtsCacheVoiceScope(voice);

    String cacheKey = sha256Hex(
      String.join(
        "\n",
        ttsCacheVersion,
        TTS_CACHE_MODEL_SCOPE,
        cacheVoiceScope,
        TTS_CACHE_RESPONSE_FORMAT_SCOPE,
        instructions == null ? "" : instructions,
        normalizedInput
      )
    );
    String objectKey = "tts/%s/%s/%s/%s.%s".formatted(
      ttsCacheVersion,
      TTS_CACHE_RESPONSE_FORMAT_SCOPE,
      sanitizeCachePathSegment(cacheVoiceScope),
      cacheKey,
      "mp3"
    );

    return new TtsCacheRequest(
      cacheKey,
      inputText,
      normalizedInput,
      TTS_CACHE_MODEL_SCOPE,
      voice,
      cacheVoiceScope,
      TTS_CACHE_RESPONSE_FORMAT_SCOPE,
      instructions,
      "audio/mpeg",
      objectKey
    );
  }

  private ResponseEntity<byte[]> buildAudioResponse(
    byte[] audio,
    String contentType
  ) {
    HttpHeaders headers = new HttpHeaders();
    headers.setContentType(MediaType.valueOf(contentType));
    headers.setContentLength(audio.length);
    headers.setCacheControl("no-store");
    return ResponseEntity.ok().headers(headers).body(audio);
  }

  private String normalizeOrDefault(String value, String defaultValue) {
    if (value == null) {
      return defaultValue;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? defaultValue : normalized;
  }

  private String normalizeNullable(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }

  private String normalizeCacheText(String value) {
    return value.trim().replaceAll("\\s+", " ");
  }

  private String sanitizeCachePathSegment(String value) {
    String normalized = normalizeOrDefault(value, "default");
    return normalized.replaceAll("[^A-Za-z0-9._-]", "_");
  }

  private String resolveTtsCacheVoiceScope(String voice) {
    if (voice == null || TTS_CACHE_VOICE_SCOPE.equals(voice)) {
      return TTS_CACHE_VOICE_SCOPE;
    }

    return voice.trim();
  }

  private String sha256Hex(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
      StringBuilder builder = new StringBuilder(hash.length * 2);
      for (byte item : hash) {
        builder.append("%02x".formatted(item));
      }
      return builder.toString();
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is not available.", exception);
    }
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

  private record TtsCacheRequest(
    String cacheKey,
    String inputText,
    String normalizedInput,
    String model,
    String voice,
    String cacheVoiceScope,
    String responseFormat,
    String instructions,
    String contentType,
    String objectKey
  ) {
    private AiChatSpeechRequest toSpeechRequest() {
      return new AiChatSpeechRequest(
        inputText,
        voice.equals(TTS_CACHE_VOICE_SCOPE) ? null : voice,
        instructions
      );
    }
  }
}
