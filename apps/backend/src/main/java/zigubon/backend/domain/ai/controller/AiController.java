package zigubon.backend.domain.ai.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiChatIntentRequest;
import zigubon.backend.domain.ai.dto.request.AiChatSpeechRequest;
import zigubon.backend.domain.ai.dto.request.AiGeneralQaRequest;
import zigubon.backend.domain.ai.dto.request.AiWeatherQaRequest;
import zigubon.backend.domain.ai.dto.request.UpdateTtsVoicePreferenceRequest;
import zigubon.backend.domain.ai.dto.response.AiArticleTitleTranslationRequestResponse;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse;
import zigubon.backend.domain.ai.dto.response.AiGeneralQaResponse;
import zigubon.backend.domain.ai.dto.response.AiWeatherQaResponse;
import zigubon.backend.domain.ai.dto.response.TtsVoiceSettingsResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.ai.service.TtsVoicePreferenceService;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/ai")
public class AiController {

  private final AiGatewayService aiGatewayService;
  private final AiRequestPrincipalResolver aiRequestPrincipalResolver;
  private final TtsVoicePreferenceService ttsVoicePreferenceService;

  public AiController(
    AiGatewayService aiGatewayService,
    AiRequestPrincipalResolver aiRequestPrincipalResolver,
    TtsVoicePreferenceService ttsVoicePreferenceService
  ) {
    this.aiGatewayService = aiGatewayService;
    this.aiRequestPrincipalResolver = aiRequestPrincipalResolver;
    this.ttsVoicePreferenceService = ttsVoicePreferenceService;
  }

  @GetMapping("/tts/voices")
  public ApiResponse<TtsVoiceSettingsResponse> getTtsVoices(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );
    UUID userId = principal
      .filter(user -> !user.signupPending())
      .map(JwtTokenProvider.JwtPrincipal::userId)
      .map(this::parseUuid)
      .orElse(null);

    return ApiResponse.success(ttsVoicePreferenceService.getSettings(userId));
  }

  @PostMapping("/tts/voice-preference")
  public ApiResponse<TtsVoiceSettingsResponse> updateTtsVoicePreference(
    @RequestBody UpdateTtsVoicePreferenceRequest payload,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    JwtTokenProvider.JwtPrincipal principal = aiRequestPrincipalResolver
      .resolveOptionalPrincipal(authorization, request)
      .filter(user -> !user.signupPending())
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Login required.")
      );
    UUID userId = parseUuid(principal.userId());

    return ApiResponse.success(
      ttsVoicePreferenceService.updatePreference(userId, payload.voiceKey())
    );
  }

  @PostMapping("/chat/intent")
  public ApiResponse<AiChatIntentResponse> parseChatIntent(
    @RequestBody AiChatIntentRequest payload,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      aiGatewayService.parseChatIntent(
        payload,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
    );
  }

  @PostMapping("/chat/speech")
  public ResponseEntity<byte[]> synthesizeChatSpeech(
    @RequestBody AiChatSpeechRequest payload,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );

    return aiGatewayService.synthesizeChatSpeech(
      payload,
      requestId,
      traceId,
      principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
    );
  }

  @PostMapping("/chat/weather-qa")
  public ApiResponse<AiWeatherQaResponse> answerWeatherQuestion(
    @RequestBody AiWeatherQaRequest payload,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      aiGatewayService.answerWeatherQuestion(
        payload,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
    );
  }

  @PostMapping("/chat/general-qa")
  public ApiResponse<AiGeneralQaResponse> answerGeneralQuestion(
    @RequestBody AiGeneralQaRequest payload,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );

    return ApiResponse.success(
      aiGatewayService.answerGeneralQuestion(
        payload,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
    );
  }

  @PostMapping("/articles/{articleId}/title-translation/request")
  public ApiResponse<AiArticleTitleTranslationRequestResponse> requestArticleTitleTranslation(
    @PathVariable UUID articleId,
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    HttpServletRequest request
  ) {
    Optional<JwtTokenProvider.JwtPrincipal> principal = aiRequestPrincipalResolver.resolveOptionalPrincipal(
      authorization,
      request
    );

    AiArticleTitleTranslationRequestResponse response = aiGatewayService
      .requestArticleTitleTranslation(
        articleId,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "Article not found.")
      );

    return ApiResponse.success(response);
  }

  private UUID parseUuid(String value) {
    try {
      return UUID.fromString(value);
    } catch (Exception exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid userId");
    }
  }
}
