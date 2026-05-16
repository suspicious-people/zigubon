package zigubon.backend.domain.ai.dto.request;

import java.util.List;

public record AiCompanyContextDraftRequest(
  String companyName,
  List<KeywordOption> keywordCatalog
) {
  public AiCompanyContextDraftRequest(String companyName) {
    this(companyName, List.of());
  }

  public AiCompanyContextDraftRequest {
    keywordCatalog =
      keywordCatalog == null ? List.of() : List.copyOf(keywordCatalog);
  }

  public record KeywordOption(String category, String code, String label) {}
}
