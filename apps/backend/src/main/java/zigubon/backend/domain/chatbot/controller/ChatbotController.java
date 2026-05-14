package zigubon.backend.domain.chatbot.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import zigubon.backend.domain.ai.dto.request.AiChatIntentRequest;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.chatbot.dto.request.ChatbotIssueQaRequest;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueRelatedVideosResponse;
import zigubon.backend.domain.chatbot.dto.response.ChatbotIssueQaResponse;
import zigubon.backend.domain.chatbot.dto.response.ChatbotOrchestrateResponse;
import zigubon.backend.domain.chatbot.service.ChatbotOrchestratorService;
import zigubon.backend.domain.chatbot.service.IssueGroundedQaService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/chatbot")
public class ChatbotController {

  private final ChatbotOrchestratorService chatbotOrchestratorService;
  private final IssueGroundedQaService issueGroundedQaService;
  private final AiRequestPrincipalResolver aiRequestPrincipalResolver;

  public ChatbotController(
    ChatbotOrchestratorService chatbotOrchestratorService,
    IssueGroundedQaService issueGroundedQaService,
    AiRequestPrincipalResolver aiRequestPrincipalResolver
  ) {
    this.chatbotOrchestratorService = chatbotOrchestratorService;
    this.issueGroundedQaService = issueGroundedQaService;
    this.aiRequestPrincipalResolver = aiRequestPrincipalResolver;
  }

  @PostMapping("/orchestrate")
  public ApiResponse<ChatbotOrchestrateResponse> orchestrate(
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
      chatbotOrchestratorService.orchestrate(
        payload,
        requestId,
        traceId,
        principal.map(JwtTokenProvider.JwtPrincipal::userId).orElse(null)
      )
    );
  }

  @PostMapping("/issues/qa")
  public ApiResponse<ChatbotIssueQaResponse> answerIssueQuestion(
    @RequestBody ChatbotIssueQaRequest payload
  ) {
    return ApiResponse.success(
      issueGroundedQaService.answerIssueQuestion(payload)
    );
  }

  @PostMapping("/issues/related-videos")
  public ApiResponse<ChatbotIssueRelatedVideosResponse> findIssueRelatedVideos(
    @RequestBody ChatbotIssueQaRequest payload
  ) {
    return ApiResponse.success(
      issueGroundedQaService.findIssueRelatedVideos(payload)
    );
  }
}
