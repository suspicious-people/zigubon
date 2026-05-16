package zigubon.backend.domain.persona.dto.request;

import java.util.List;

public record PersonaRequest(
  String name,
  String perspectiveType,
  String explanationLevel,
  PersonProfileRequest personProfile,
  CompanyProfileRequest companyProfile,
  JobCategoriesRequest jobCategories,
  List<SelectedOptionRequest> interestTopics,
  List<SelectedOptionRequest> assetTopics
) {
  public record PersonProfileRequest(
    String ageGroup,
    String careerStatus
  ) {}

  public record CompanyProfileRequest(
    String companyContext,
    CompanyKeywordsRequest keywords
  ) {}

  public record CompanyKeywordsRequest(
    List<SelectedOptionRequest> industries,
    List<SelectedOptionRequest> businessModels,
    List<SelectedOptionRequest> customers,
    List<SelectedOptionRequest> sensitiveIssues,
    List<SelectedOptionRequest> risks,
    List<SelectedOptionRequest> opportunities
  ) {}

  public record JobCategoriesRequest(
    List<SelectedOptionRequest> roles,
    List<SelectedOptionRequest> industries
  ) {}

  public record SelectedOptionRequest(String code, String label) {}
}
