package zigubon.backend.domain.ai.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import zigubon.backend.domain.ai.dto.request.AiChatIntentRequest;
import zigubon.backend.domain.ai.dto.request.AiChatSpeechRequest;
import zigubon.backend.domain.ai.dto.request.AiGeneralQaRequest;
import zigubon.backend.domain.ai.dto.request.AiWeatherQaRequest;
import zigubon.backend.domain.ai.dto.response.AiChatIntentResponse;
import zigubon.backend.domain.ai.dto.response.AiGeneralQaResponse;
import zigubon.backend.domain.ai.dto.response.AiWeatherQaResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/ai")
public class AiController {

  private final AiGatewayService aiGatewayService;
  private final AiRequestPrincipalResolver aiRequestPrincipalResolver;

  public AiController(
    AiGatewayService aiGatewayService,
    AiRequestPrincipalResolver aiRequestPrincipalResolver
  ) {
    this.aiGatewayService = aiGatewayService;
    this.aiRequestPrincipalResolver = aiRequestPrincipalResolver;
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
}
