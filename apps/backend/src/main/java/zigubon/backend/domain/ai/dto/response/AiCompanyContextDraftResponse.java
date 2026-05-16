package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record AiCompanyContextDraftResponse(
  String companyName,
  String suggestedPersonaName,
  String companyContext,
  ExtractedContext extractedContext,
  List<Source> sources,
  List<String> warnings
) {
  public AiCompanyContextDraftResponse {
    sources = sources == null ? List.of() : List.copyOf(sources);
    warnings = warnings == null ? List.of() : List.copyOf(warnings);
    extractedContext =
      extractedContext == null ? ExtractedContext.empty() : extractedContext;
  }

  public static AiCompanyContextDraftResponse fallback(
    String companyName,
    String warning
  ) {
    String normalizedCompanyName = normalizeCompanyName(companyName);
    return new AiCompanyContextDraftResponse(
      normalizedCompanyName,
      normalizedCompanyName + " 관점",
      normalizedCompanyName +
      "에 대한 공개 정보를 충분히 확인하지 못했습니다. 회사의 사업 영역, 주요 고객, 민감 이슈, 리스크와 기회 요소를 직접 검토해 보완해 주세요.",
      ExtractedContext.empty(),
      List.of(),
      List.of(warning)
    );
  }

  private static String normalizeCompanyName(String companyName) {
    if (companyName == null || companyName.isBlank()) {
      return "회사";
    }
    return companyName.trim();
  }

  public record ExtractedContext(
    List<String> industries,
    List<String> businessModel,
    List<String> customers,
    List<String> sensitiveIssues,
    List<String> businessRisks,
    List<String> opportunities
  ) {
    public ExtractedContext {
      industries = industries == null ? List.of() : List.copyOf(industries);
      businessModel =
        businessModel == null ? List.of() : List.copyOf(businessModel);
      customers = customers == null ? List.of() : List.copyOf(customers);
      sensitiveIssues =
        sensitiveIssues == null ? List.of() : List.copyOf(sensitiveIssues);
      businessRisks =
        businessRisks == null ? List.of() : List.copyOf(businessRisks);
      opportunities =
        opportunities == null ? List.of() : List.copyOf(opportunities);
    }

    public static ExtractedContext empty() {
      return new ExtractedContext(
        List.of(),
        List.of(),
        List.of(),
        List.of(),
        List.of(),
        List.of()
      );
    }
  }

  public record Source(String title, String url, String sourceType) {}
}
