package zigubon.backend.domain.auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.JobCategoriesResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.UserProfileResponse;
import zigubon.backend.domain.auth.service.OnboardingProfileTextBuilder.BuiltProfileText;

class OnboardingProfileTextBuilderTest {

  private final OnboardingProfileTextBuilder builder =
    new OnboardingProfileTextBuilder();

  @Test
  void buildEmbeddingTextUsesKoreanLabelsAndExcludesExplanationLevel() {
    OnboardingResponse onboarding = onboarding(
      "EMPLOYED",
      "EASY",
      List.of(
        option("ROLE_BUSINESS", "비즈니스 / 전략"),
        option("ROLE_TECH", "기술 / 개발 / 엔지니어링"),
        option("ROLE_TECH_DUPLICATE", "기술 / 개발 / 엔지니어링")
      ),
      List.of(
        option("INDUSTRY_SEMICONDUCTOR", "반도체 / 전자"),
        option("INDUSTRY_AI", "데이터 / 머신러닝 / AI")
      ),
      List.of(
        option("INTEREST_FED", "미국 연준 & 글로벌 금리"),
        option("INTEREST_SEMICONDUCTOR", "글로벌 반도체 패권 경쟁")
      ),
      List.of(
        option("ASSET_GLOBAL_STOCK", "미국/해외 주식"),
        option("ASSET_DOLLAR", "달러")
      )
    );

    String embeddingText = builder.buildEmbeddingText(onboarding);

    assertThat(embeddingText)
      .isEqualTo(
        String.join(
          "\n",
          "사용자는 직장인이다.",
          "가까운 역할은 기술 / 개발 / 엔지니어링, 비즈니스 / 전략이다.",
          "관심 산업은 데이터 / 머신러닝 / AI, 반도체 / 전자이다.",
          "관심 이슈는 글로벌 반도체 패권 경쟁, 미국 연준 & 글로벌 금리이다.",
          "자산 관심은 달러, 미국/해외 주식이다."
        )
      );
    assertThat(embeddingText).doesNotContain("EASY");
  }

  @Test
  void buildIsStableWhenOnlySelectionOrderAndExplanationLevelChange() {
    OnboardingResponse first = onboarding(
      "EMPLOYED",
      "EASY",
      List.of(
        option("ROLE_BUSINESS", "비즈니스 / 전략"),
        option("ROLE_TECH", "기술 / 개발 / 엔지니어링")
      ),
      List.of(option("INDUSTRY_AI", "데이터 / 머신러닝 / AI")),
      List.of(
        option("INTEREST_FED", "미국 연준 & 글로벌 금리"),
        option("INTEREST_SEMICONDUCTOR", "글로벌 반도체 패권 경쟁")
      ),
      List.of(option("ASSET_DOLLAR", "달러"))
    );
    OnboardingResponse second = onboarding(
      "EMPLOYED",
      "GENERAL",
      List.of(
        option("ROLE_TECH", "기술 / 개발 / 엔지니어링"),
        option("ROLE_BUSINESS", "비즈니스 / 전략")
      ),
      List.of(option("INDUSTRY_AI", "데이터 / 머신러닝 / AI")),
      List.of(
        option("INTEREST_SEMICONDUCTOR", "글로벌 반도체 패권 경쟁"),
        option("INTEREST_FED", "미국 연준 & 글로벌 금리")
      ),
      List.of(option("ASSET_DOLLAR", "달러"))
    );

    BuiltProfileText firstBuilt = builder.build(first);
    BuiltProfileText secondBuilt = builder.build(second);

    assertThat(secondBuilt.embeddingText()).isEqualTo(firstBuilt.embeddingText());
    assertThat(secondBuilt.embeddingHash()).isEqualTo(firstBuilt.embeddingHash());
  }

  @Test
  void buildHashChangesWhenInterestChanges() {
    BuiltProfileText first = builder.build(
      onboarding(
        "EMPLOYED",
        "GENERAL",
        List.of(option("ROLE_TECH", "기술 / 개발 / 엔지니어링")),
        List.of(),
        List.of(option("INTEREST_SEMICONDUCTOR", "글로벌 반도체 패권 경쟁")),
        List.of()
      )
    );
    BuiltProfileText second = builder.build(
      onboarding(
        "EMPLOYED",
        "GENERAL",
        List.of(option("ROLE_TECH", "기술 / 개발 / 엔지니어링")),
        List.of(),
        List.of(option("INTEREST_FED", "미국 연준 & 글로벌 금리")),
        List.of()
      )
    );

    assertThat(first.embeddingHash()).matches("[0-9a-f]{64}");
    assertThat(second.embeddingHash()).isNotEqualTo(first.embeddingHash());
  }

  private OnboardingResponse onboarding(
    String careerStatus,
    String explanationLevel,
    List<SelectedOptionResponse> roles,
    List<SelectedOptionResponse> industries,
    List<SelectedOptionResponse> interestTopics,
    List<SelectedOptionResponse> assetTopics
  ) {
    return new OnboardingResponse(
      new UserProfileResponse(careerStatus, explanationLevel),
      new JobCategoriesResponse(roles, industries),
      interestTopics,
      assetTopics
    );
  }

  private SelectedOptionResponse option(String code, String label) {
    return new SelectedOptionResponse(code, label);
  }
}
