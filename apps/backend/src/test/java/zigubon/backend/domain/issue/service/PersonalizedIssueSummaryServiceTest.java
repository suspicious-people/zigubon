package zigubon.backend.domain.issue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import zigubon.backend.domain.ai.exception.AiErrorCode;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueSummaryResponse;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository;
import zigubon.backend.domain.issue.repository.PersonalizedIssueSummaryRepository.IssueSummaryContextRow;
import zigubon.backend.domain.persona.dto.response.PersonaResponse;
import zigubon.backend.domain.persona.service.PersonaService;
import zigubon.backend.global.exception.BusinessException;

class PersonalizedIssueSummaryServiceTest {

  private final PersonaService personaService = mock(PersonaService.class);
  private final PersonalizedIssueSummaryRepository repository = mock(
    PersonalizedIssueSummaryRepository.class
  );
  private final AiGatewayService aiGatewayService = mock(AiGatewayService.class);
  private final PersonalizedIssueSummaryService service = new PersonalizedIssueSummaryService(
    personaService,
    repository,
    aiGatewayService
  );

  @Test
  void companyFallbackReturnsWeakRelevanceMessageForUnrelatedIssue() {
    UUID userId = UUID.randomUUID();
    UUID issueId = UUID.randomUUID();
    UUID personaId = UUID.randomUUID();
    PersonaResponse persona = samsungPersona(userId, personaId);
    when(personaService.resolvePersonaId(userId, personaId.toString()))
      .thenReturn(personaId);
    when(personaService.getPersona(userId, personaId)).thenReturn(persona);
    when(personaService.buildPersonaSnapshotHash(userId, personaId))
      .thenReturn("snapshot");
    when(
      repository.findPersonaContent(personaId, issueId, "snapshot", "personalized-impact-v2")
    )
      .thenReturn(Optional.empty());
    when(repository.findIssueSummaryContext(issueId))
      .thenReturn(
        Optional.of(
          new IssueSummaryContextRow(
            issueId,
            "ROOT",
            "알힐랄 신임 단장, 감독 유지 이유 공개",
            "사우디 축구단 알힐랄의 신임 단장이 감독 유지 이유를 설명했습니다.",
            "축구 구단 운영과 감독 선임 관련 이슈입니다.",
            List.of("축구", "감독")
          )
        )
      );
    when(
      aiGatewayService.generatePersonalizedIssueSummary(
        any(),
        eq("req-1"),
        eq("trace-1"),
        eq(userId.toString())
      )
    )
      .thenThrow(new BusinessException(AiErrorCode.AI_UPSTREAM_UNAVAILABLE));

    PersonalizedIssueSummaryResponse response = service.getOrCreatePersonalizedSummary(
      issueId,
      userId,
      personaId.toString(),
      "req-1",
      "trace-1"
    );

    assertThat(response.content()).contains("직접 연결할 만한 근거가 부족합니다");
    assertThat(response.content()).doesNotContain("비용, 규제, 고객 수요");
    assertThat(response.highlightKeywords()).contains("삼성전자");
    verify(repository, never())
      .upsertPersonaContent(any(), any(), anyString(), anyString(), anyString(), any(), any());
  }

  @Test
  void companyFallbackKeepsImpactMessageForRelatedIssue() {
    UUID userId = UUID.randomUUID();
    UUID issueId = UUID.randomUUID();
    UUID personaId = UUID.randomUUID();
    PersonaResponse persona = samsungPersona(userId, personaId);
    when(personaService.resolvePersonaId(userId, personaId.toString()))
      .thenReturn(personaId);
    when(personaService.getPersona(userId, personaId)).thenReturn(persona);
    when(personaService.buildPersonaSnapshotHash(userId, personaId))
      .thenReturn("snapshot");
    when(
      repository.findPersonaContent(personaId, issueId, "snapshot", "personalized-impact-v2")
    )
      .thenReturn(Optional.empty());
    when(repository.findIssueSummaryContext(issueId))
      .thenReturn(
        Optional.of(
          new IssueSummaryContextRow(
            issueId,
            "ROOT",
            "개인 빚투 늘어 삼성전자 투자",
            "개인 투자자들이 대거 빚을 내 삼성전자에 투자하는 흐름이 커졌습니다.",
            "주가 변동성과 주주환원 커뮤니케이션이 함께 주목됩니다.",
            List.of("삼성전자", "주가 변동성")
          )
        )
      );
    when(
      aiGatewayService.generatePersonalizedIssueSummary(
        any(),
        eq("req-1"),
        eq("trace-1"),
        eq(userId.toString())
      )
    )
      .thenThrow(new BusinessException(AiErrorCode.AI_UPSTREAM_UNAVAILABLE));

    PersonalizedIssueSummaryResponse response = service.getOrCreatePersonalizedSummary(
      issueId,
      userId,
      personaId.toString(),
      "req-1",
      "trace-1"
    );

    assertThat(response.content()).contains("삼성전자에서는 개인 빚투 늘어 삼성전자 투자");
    assertThat(response.content()).doesNotContain("직접 연결할 만한 근거가 부족합니다");
    assertThat(response.highlightKeywords()).contains("삼성전자");
  }

  private PersonaResponse samsungPersona(UUID userId, UUID personaId) {
    return new PersonaResponse(
      personaId.toString(),
      userId.toString(),
      "삼성전자",
      "COMPANY",
      "GENERAL",
      true,
      true,
      null,
      new PersonaResponse.CompanyProfileResponse(
        "삼성전자는 반도체, 모바일, 가전 등 제조와 IT 사업을 운영합니다.",
        "hash",
        new PersonaResponse.CompanyKeywordsResponse(
          List.of(option("INDUSTRY_IT", "IT/소프트웨어"), option("INDUSTRY_MANUFACTURING", "제조")),
          List.of(option("MODEL_DEVICE", "디바이스 판매")),
          List.of(option("CUSTOMER_ENTERPRISE", "기업 고객"), option("CUSTOMER_CONSUMER", "일반 소비자")),
          List.of(option("ISSUE_SUPPLY_CHAIN", "공급망 관리")),
          List.of(option("RISK_SUPPLY_CHAIN", "공급망 리스크")),
          List.of(option("OPPORTUNITY_AI", "AI 서비스 확대"))
        )
      ),
      new PersonaResponse.JobCategoriesResponse(List.of(), List.of()),
      List.of(),
      List.of()
    );
  }

  private PersonaResponse.SelectedOptionResponse option(String code, String label) {
    return new PersonaResponse.SelectedOptionResponse(code, label);
  }
}
