package zigubon.backend.domain.persona.dto.response;

import java.util.List;

public record PersonaResponse(
  String id,
  String userId,
  String name,
  String perspectiveType,
  String explanationLevel,
  boolean isDefault,
  boolean isActive,
  PersonProfileResponse personProfile,
  CompanyProfileResponse companyProfile,
  JobCategoriesResponse jobCategories,
  List<SelectedOptionResponse> interestTopics,
  List<SelectedOptionResponse> assetTopics
) {
  public record PersonProfileResponse(
    String ageGroup,
    String careerStatus
  ) {}

  public record CompanyProfileResponse(
    String companyContext,
    String contextHash,
    CompanyKeywordsResponse keywords
  ) {}

  public record CompanyKeywordsResponse(
    List<SelectedOptionResponse> industries,
    List<SelectedOptionResponse> businessModels,
    List<SelectedOptionResponse> customers,
    List<SelectedOptionResponse> sensitiveIssues,
    List<SelectedOptionResponse> risks,
    List<SelectedOptionResponse> opportunities
  ) {}

  public record JobCategoriesResponse(
    List<SelectedOptionResponse> roles,
    List<SelectedOptionResponse> industries
  ) {}

  public record SelectedOptionResponse(String code, String label) {}

  public record PersonaSummaryResponse(
    String id,
    String name,
    String perspectiveType,
    boolean isDefault
  ) {}
}
