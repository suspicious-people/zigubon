package zigubon.backend.domain.persona.service;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiCompanyContextDraftRequest;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.persona.dto.request.CompanyContextDraftRequest;
import zigubon.backend.domain.persona.dto.response.CompanyContextDraftResponse;

@Service
public class CompanyContextDraftService {

  private static final int MAX_COMPANY_NAME_LENGTH = 120;

  private final AiGatewayService aiGatewayService;

  public CompanyContextDraftService(AiGatewayService aiGatewayService) {
    this.aiGatewayService = aiGatewayService;
  }

  public CompanyContextDraftResponse createDraft(
    UUID userId,
    CompanyContextDraftRequest request,
    String requestId,
    String traceId
  ) {
    String companyName = requireCompanyName(request == null
        ? null
        : request.companyName());
    AiCompanyContextDraftResponse response =
      aiGatewayService.generateCompanyContextDraft(
        new AiCompanyContextDraftRequest(companyName),
        requestId,
        traceId,
        userId == null ? null : userId.toString()
      );
    return CompanyContextDraftResponse.from(response);
  }

  private String requireCompanyName(String value) {
    if (value == null || value.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "회사명이 필요합니다.");
    }
    String normalized = value.trim();
    if (normalized.length() > MAX_COMPANY_NAME_LENGTH) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "회사명은 120자 이하여야 합니다."
      );
    }
    return normalized;
  }
}
