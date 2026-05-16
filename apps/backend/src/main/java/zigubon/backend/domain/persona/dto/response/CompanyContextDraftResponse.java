package zigubon.backend.domain.persona.dto.response;

import java.util.List;
import zigubon.backend.domain.ai.dto.response.AiCompanyContextDraftResponse;

public record CompanyContextDraftResponse(
  String companyName,
  String suggestedPersonaName,
  String companyContext,
  ExtractedContext extractedContext,
  List<Source> sources,
  List<String> warnings
) {
  public CompanyContextDraftResponse {
    sources = sources == null ? List.of() : List.copyOf(sources);
    warnings = warnings == null ? List.of() : List.copyOf(warnings);
    extractedContext =
      extractedContext == null ? ExtractedContext.empty() : extractedContext;
  }

  public static CompanyContextDraftResponse from(
    AiCompanyContextDraftResponse response
  ) {
    return new CompanyContextDraftResponse(
      response.companyName(),
      response.suggestedPersonaName(),
      response.companyContext(),
      ExtractedContext.from(response.extractedContext()),
      response.sources().stream().map(Source::from).toList(),
      response.warnings()
    );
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

    private static ExtractedContext from(
      AiCompanyContextDraftResponse.ExtractedContext context
    ) {
      if (context == null) {
        return empty();
      }
      return new ExtractedContext(
        context.industries(),
        context.businessModel(),
        context.customers(),
        context.sensitiveIssues(),
        context.businessRisks(),
        context.opportunities()
      );
    }
  }

  public record Source(String title, String url, String sourceType) {
    private static Source from(AiCompanyContextDraftResponse.Source source) {
      return new Source(source.title(), source.url(), source.sourceType());
    }
  }
}
