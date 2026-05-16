package zigubon.backend.domain.persona.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.request.AiCompanyContextDraftRequest;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse.ExtractedContext;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.persona.dto.request.CompanyContextDraftRequest;
import zigubon.backend.domain.persona.dto.response.CompanyContextDraftResponse;

class CompanyContextDraftServiceTest {

  private final AiGatewayService aiGatewayService = mock(AiGatewayService.class);
  private final NamedParameterJdbcTemplate jdbcTemplate = mock(
    NamedParameterJdbcTemplate.class
  );
  private final CompanyContextDraftService service = new CompanyContextDraftService(
    aiGatewayService,
    jdbcTemplate
  );

  @Test
  void createsCompanyContextDraftWithoutSavingPersona() {
    UUID userId = UUID.randomUUID();
    List<AiCompanyContextDraftRequest.KeywordOption> keywordCatalog = List.of(
      new AiCompanyContextDraftRequest.KeywordOption(
        "INDUSTRY",
        "IT_SOFTWARE",
        "IT/소프트웨어"
      ),
      new AiCompanyContextDraftRequest.KeywordOption(
        "BUSINESS_MODEL",
        "PLATFORM_OPERATION",
        "플랫폼 운영"
      ),
      new AiCompanyContextDraftRequest.KeywordOption(
        "CUSTOMER",
        "GENERAL_CONSUMER",
        "일반 소비자"
      ),
      new AiCompanyContextDraftRequest.KeywordOption(
        "SENSITIVE_ISSUE",
        "REGULATORY_COMPLIANCE",
        "규제 준수"
      ),
      new AiCompanyContextDraftRequest.KeywordOption(
        "RISK",
        "REGULATORY_COMPLIANCE_RISK",
        "규제/컴플라이언스 리스크"
      ),
      new AiCompanyContextDraftRequest.KeywordOption(
        "OPPORTUNITY",
        "AI_AUTOMATION",
        "AI/자동화 활용"
      )
    );
    when(jdbcTemplate.query(anyString(), any(Map.class), any(RowMapper.class)))
      .thenReturn(keywordCatalog);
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
            List.of("IT_SOFTWARE"),
            List.of("PLATFORM_OPERATION"),
            List.of("GENERAL_CONSUMER", "테이블에 없는 고객"),
            List.of("REGULATORY_COMPLIANCE"),
            List.of("REGULATORY_COMPLIANCE_RISK"),
            List.of("AI_AUTOMATION")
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
      .containsExactly("IT/소프트웨어");
    assertThat(response.extractedContext().businessModel())
      .containsExactly("플랫폼 운영");
    assertThat(response.extractedContext().customers()).containsExactly("일반 소비자");
    assertThat(response.extractedContext().sensitiveIssues())
      .containsExactly("규제 준수");
    assertThat(response.extractedContext().businessRisks())
      .containsExactly("규제/컴플라이언스 리스크");
    assertThat(response.extractedContext().opportunities())
      .containsExactly("AI/자동화 활용");
    assertThat(response.sources())
      .extracting(CompanyContextDraftResponse.Source::sourceType)
      .containsExactly("OFFICIAL");

    verify(aiGatewayService)
      .generateCompanyContextDraft(
        new AiCompanyContextDraftRequest("카카오", keywordCatalog),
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
