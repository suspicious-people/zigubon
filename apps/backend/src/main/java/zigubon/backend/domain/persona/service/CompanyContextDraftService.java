package zigubon.backend.domain.persona.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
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
  private final NamedParameterJdbcTemplate jdbcTemplate;

  public CompanyContextDraftService(
    AiGatewayService aiGatewayService,
    NamedParameterJdbcTemplate jdbcTemplate
  ) {
    this.aiGatewayService = aiGatewayService;
    this.jdbcTemplate = jdbcTemplate;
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
    List<AiCompanyContextDraftRequest.KeywordOption> keywordCatalog =
      findKeywordCatalog();
    AiCompanyContextDraftResponse response =
      aiGatewayService.generateCompanyContextDraft(
        new AiCompanyContextDraftRequest(companyName, keywordCatalog),
        requestId,
        traceId,
        userId == null ? null : userId.toString()
      );
    return normalizeDraftKeywords(
      CompanyContextDraftResponse.from(response),
      keywordCatalog
    );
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

  private CompanyContextDraftResponse normalizeDraftKeywords(
    CompanyContextDraftResponse draft,
    List<AiCompanyContextDraftRequest.KeywordOption> catalog
  ) {
    CompanyContextDraftResponse.ExtractedContext context =
      draft.extractedContext();
    CompanyContextDraftResponse.ExtractedContext normalized =
      new CompanyContextDraftResponse.ExtractedContext(
        normalizeKeywordLabels(context.industries(), "INDUSTRY", catalog),
        normalizeKeywordLabels(
          context.businessModel(),
          "BUSINESS_MODEL",
          catalog
        ),
        normalizeKeywordLabels(context.customers(), "CUSTOMER", catalog),
        normalizeKeywordLabels(
          context.sensitiveIssues(),
          "SENSITIVE_ISSUE",
          catalog
        ),
        normalizeKeywordLabels(context.businessRisks(), "RISK", catalog),
        normalizeKeywordLabels(
          context.opportunities(),
          "OPPORTUNITY",
          catalog
        )
      );

    return new CompanyContextDraftResponse(
      draft.companyName(),
      draft.suggestedPersonaName(),
      draft.companyContext(),
      normalized,
      draft.sources(),
      draft.warnings()
    );
  }

  private List<String> normalizeKeywordLabels(
    List<String> values,
    String category,
    List<AiCompanyContextDraftRequest.KeywordOption> catalog
  ) {
    if (values == null || values.isEmpty() || catalog.isEmpty()) {
      return List.of();
    }
    Map<String, String> labelByCodeOrLabel = new LinkedHashMap<>();
    for (AiCompanyContextDraftRequest.KeywordOption option : catalog) {
      if (!category.equals(option.category())) {
        continue;
      }
      labelByCodeOrLabel.put(normalizeKey(option.code()), option.label());
      labelByCodeOrLabel.put(normalizeKey(option.label()), option.label());
    }

    return values
      .stream()
      .map(value -> labelByCodeOrLabel.get(normalizeKey(value)))
      .filter(Objects::nonNull)
      .distinct()
      .toList();
  }

  private String normalizeKey(String value) {
    return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
  }

  private List<AiCompanyContextDraftRequest.KeywordOption> findKeywordCatalog() {
    return jdbcTemplate.query(
      """
        SELECT category, code, name_ko
        FROM company_keywords
        WHERE is_active = TRUE
        ORDER BY category, sort_order, name_ko
      """,
      Map.of(),
      (rs, rowNum) -> new AiCompanyContextDraftRequest.KeywordOption(
        rs.getString("category"),
        rs.getString("code"),
        rs.getString("name_ko")
      )
    );
  }
}
