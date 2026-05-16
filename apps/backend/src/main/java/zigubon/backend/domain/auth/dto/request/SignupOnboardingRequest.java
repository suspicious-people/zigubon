package zigubon.backend.domain.auth.dto.request;

import java.util.List;

public record SignupOnboardingRequest(
  UserProfileRequest userProfile,
  JobCategoriesRequest jobCategories,
  List<SelectedOptionRequest> interestTopics,
  List<SelectedOptionRequest> assetTopics,
  String perspectiveType,
  String personaName,
  CompanyProfileRequest companyProfile
) {
  public SignupOnboardingRequest(
    UserProfileRequest userProfile,
    JobCategoriesRequest jobCategories,
    List<SelectedOptionRequest> interestTopics,
    List<SelectedOptionRequest> assetTopics
  ) {
    this(userProfile, jobCategories, interestTopics, assetTopics, null, null, null);
  }

  public record UserProfileRequest(
    String careerStatus,
    String explanationLevel
  ) {}

  public record JobCategoriesRequest(
    List<SelectedOptionRequest> roles,
    List<SelectedOptionRequest> industries
  ) {}

  public record CompanyProfileRequest(
    String companyName,
    String companyContext
  ) {}

  public record SelectedOptionRequest(String code, String label) {}
}
