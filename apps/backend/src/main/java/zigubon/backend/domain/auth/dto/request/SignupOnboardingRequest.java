package zigubon.backend.domain.auth.dto.request;

import java.util.List;

public record SignupOnboardingRequest(
  UserProfileRequest userProfile,
  JobCategoriesRequest jobCategories,
  List<SelectedOptionRequest> interestTopics,
  List<SelectedOptionRequest> assetTopics
) {
  public record UserProfileRequest(
    String careerStatus,
    String explanationLevel
  ) {}

  public record JobCategoriesRequest(
    List<SelectedOptionRequest> roles,
    List<SelectedOptionRequest> industries
  ) {}

  public record SelectedOptionRequest(String code, String label) {}
}
