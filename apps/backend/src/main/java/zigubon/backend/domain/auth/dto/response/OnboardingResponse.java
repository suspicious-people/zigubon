package zigubon.backend.domain.auth.dto.response;

import java.util.List;

public record OnboardingResponse(
  UserProfileResponse userProfile,
  JobCategoriesResponse jobCategories,
  List<SelectedOptionResponse> interestTopics,
  List<SelectedOptionResponse> assetTopics
) {
  public record UserProfileResponse(
    String careerStatus,
    String explanationLevel
  ) {}

  public record JobCategoriesResponse(
    List<SelectedOptionResponse> roles,
    List<SelectedOptionResponse> industries
  ) {}

  public record SelectedOptionResponse(String code, String label) {}
}
