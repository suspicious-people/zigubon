package zigubon.backend.domain.persona.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiCompanyContextDraftRequest;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse.ExtractedContext;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.persona.dto.request.CompanyContextDraftRequest;
import zigubon.backend.domain.persona.dto.response.CompanyContextDraftResponse;

class CompanyContextDraftServiceTest {

  private final AiGatewayService aiGatewayService = mock(AiGatewayService.class);
  private final CompanyContextDraftService service = new CompanyContextDraftService(
    aiGatewayService
  );

  @Test
  void createsCompanyContextDraftWithoutSavingPersona() {
    UUID userId = UUID.randomUUID();
    when(
      aiGatewayService.generateCompanyContextDraft(
        any(AiCompanyContextDraftRequest.class),
        eq("req-1"),
        eq("trace-1"),
        eq(userId.toString())
      )
    )
      .thenReturn(
        new AiCompanyContextDraftResponse(
          "카카오",
          "카카오 관점",
          "카카오는 국내 주요 IT 플랫폼 기업입니다.",
          new ExtractedContext(
            List.of("IT", "플랫폼"),
            List.of("광고", "콘텐츠"),
            List.of("일반 사용자"),
            List.of("플랫폼 규제"),
            List.of("규제 강화"),
            List.of("AI 서비스 확대")
          ),
          List.of(
            new AiCompanyContextDraftResponse.Source(
              "회사 공식 소개",
              "https://www.kakaocorp.com",
              "OFFICIAL"
            )
          ),
          List.of()
        )
      );

    CompanyContextDraftResponse response = service.createDraft(
      userId,
      new CompanyContextDraftRequest(" 카카오 "),
      "req-1",
      "trace-1"
    );

    assertThat(response.companyName()).isEqualTo("카카오");
    assertThat(response.suggestedPersonaName()).isEqualTo("카카오 관점");
    assertThat(response.companyContext()).contains("IT 플랫폼");
    assertThat(response.extractedContext().industries())
      .containsExactly("IT", "플랫폼");
    assertThat(response.sources())
      .extracting(CompanyContextDraftResponse.Source::sourceType)
      .containsExactly("OFFICIAL");

    verify(aiGatewayService)
      .generateCompanyContextDraft(
        new AiCompanyContextDraftRequest("카카오"),
        "req-1",
        "trace-1",
        userId.toString()
      );
  }

  @Test
  void rejectsBlankCompanyName() {
    assertThatThrownBy(() ->
        service.createDraft(
          UUID.randomUUID(),
          new CompanyContextDraftRequest(" "),
          null,
          null
        )
      )
      .isInstanceOf(ResponseStatusException.class)
      .hasMessageContaining("회사명이 필요합니다.");
  }
}
