package zigubon.backend.domain.auth.dto.response;

import java.util.List;

public record OnboardingResponse(
  UserProfileResponse userProfile,
  JobCategoriesResponse jobCategories,
  List<SelectedOptionResponse> interestTopics,
  List<SelectedOptionResponse> assetTopics,
  String perspectiveType,
  String name,
  CompanyProfileResponse companyProfile
) {
  public OnboardingResponse(
    UserProfileResponse userProfile,
    JobCategoriesResponse jobCategories,
    List<SelectedOptionResponse> interestTopics,
    List<SelectedOptionResponse> assetTopics
  ) {
    this(
      userProfile,
      jobCategories,
      interestTopics,
      assetTopics,
      "PERSON",
      "개인 프로필",
      null
    );
  }

  public record UserProfileResponse(
    String careerStatus,
    String explanationLevel
  ) {}

  public record JobCategoriesResponse(
    List<SelectedOptionResponse> roles,
    List<SelectedOptionResponse> industries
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

  public record SelectedOptionResponse(String code, String label) {}
}
