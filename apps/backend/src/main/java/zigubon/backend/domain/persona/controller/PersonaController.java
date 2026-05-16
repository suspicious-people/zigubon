package zigubon.backend.domain.persona.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.service.AiRequestPrincipalResolver;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.persona.dto.request.CompanyContextDraftRequest;
import zigubon.backend.domain.persona.dto.request.PersonaRequest;
import zigubon.backend.domain.persona.dto.response.CompanyContextDraftResponse;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;
import zigubon.backend.domain.persona.service.CompanyContextDraftService;
import zigubon.backend.domain.persona.service.PersonaService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping({ "/api/personas", "/api/v1/personas" })
public class PersonaController {

  private final PersonaService personaService;
  private final CompanyContextDraftService companyContextDraftService;
  private final AiRequestPrincipalResolver principalResolver;

  public PersonaController(
    PersonaService personaService,
    CompanyContextDraftService companyContextDraftService,
    AiRequestPrincipalResolver principalResolver
  ) {
    this.personaService = personaService;
    this.companyContextDraftService = companyContextDraftService;
    this.principalResolver = principalResolver;
  }

  @GetMapping
  public ApiResponse<List<PersonaResponse>> getPersonas(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    return ApiResponse.success(personaService.getPersonas(userId));
  }

  @PostMapping
  public ApiResponse<PersonaResponse> createPersona(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestBody PersonaRequest personaRequest,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    return ApiResponse.success(personaService.createPersona(userId, personaRequest));
  }

  @PostMapping("/company-context/draft")
  public ApiResponse<CompanyContextDraftResponse> createCompanyContextDraft(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    @RequestBody CompanyContextDraftRequest draftRequest,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    return ApiResponse.success(
      companyContextDraftService.createDraft(userId, draftRequest, requestId, traceId)
    );
  }

  @GetMapping("/{personaId}")
  public ApiResponse<PersonaResponse> getPersona(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable UUID personaId,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    return ApiResponse.success(personaService.getPersona(userId, personaId));
  }

  @PatchMapping("/{personaId}")
  public ApiResponse<PersonaResponse> updatePersona(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable UUID personaId,
    @RequestBody PersonaRequest personaRequest,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    return ApiResponse.success(
      personaService.updatePersona(userId, personaId, personaRequest)
    );
  }

  @DeleteMapping("/{personaId}")
  public ApiResponse<Void> deletePersona(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable UUID personaId,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    personaService.deletePersona(userId, personaId);
    return ApiResponse.success();
  }

  @PatchMapping("/{personaId}/default")
  public ApiResponse<PersonaResponse> setDefaultPersona(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable UUID personaId,
    HttpServletRequest request
  ) {
    UUID userId = resolveUserId(authorization, request);
    return ApiResponse.success(personaService.setDefaultPersona(userId, personaId));
  }

  private UUID resolveUserId(String authorization, HttpServletRequest request) {
    JwtTokenProvider.JwtPrincipal principal = principalResolver
      .resolveOptionalPrincipal(authorization, request)
      .filter(user -> !user.signupPending())
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.UNAUTHORIZED,
          "Login is required."
        )
      );
    return UUID.fromString(principal.userId());
  }
}
