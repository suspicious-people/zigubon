package zigubon.backend.domain.auth.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse;
import zigubon.backend.domain.auth.dto.response.OnboardingResponse.SelectedOptionResponse;

@Component
public class OnboardingProfileTextBuilder {

  private static final Map<String, String> CAREER_STATUS_LABELS = Map.ofEntries(
    Map.entry("STUDENT", "학생"),
    Map.entry("JOB_SEEKER", "취업준비생"),
    Map.entry("EMPLOYED", "직장인"),
    Map.entry("FREELANCER", "프리랜서"),
    Map.entry("SELF_EMPLOYED", "자영업자"),
    Map.entry("STARTUP_PREPARING", "창업 준비 중"),
    Map.entry("STARTUP_EMPLOYEE", "스타트업 종사자"),
    Map.entry("UNEMPLOYED", "무직"),
    Map.entry("ON_LEAVE", "휴직 중"),
    Map.entry("CAREER_TRANSITION", "이직/커리어 전환 준비 중"),
    Map.entry("CAREGIVING_HOMEMAKER", "전업/돌봄"),
    Map.entry("RETIRED", "은퇴"),
    Map.entry("OTHER", "기타")
  );

  public BuiltProfileText build(OnboardingResponse onboarding) {
    String embeddingText = buildEmbeddingText(onboarding);
    return new BuiltProfileText(
      embeddingText,
      buildEmbeddingHash(embeddingText)
    );
  }

  public String buildEmbeddingText(OnboardingResponse onboarding) {
    if (onboarding == null || onboarding.userProfile() == null) {
      throw new IllegalArgumentException("온보딩 프로필 정보가 필요합니다.");
    }

    List<String> lines = new ArrayList<>();
    lines.add(
      "사용자는 " +
      labelCareerStatus(onboarding.userProfile().careerStatus()) +
      "이다."
    );
    appendOptionLine(
      lines,
      "가까운 역할은 ",
      optionLabels(roles(onboarding)),
      "이다."
    );
    appendOptionLine(
      lines,
      "관심 산업은 ",
      optionLabels(industries(onboarding)),
      "이다."
    );
    appendOptionLine(
      lines,
      "관심 이슈는 ",
      optionLabels(onboarding.interestTopics()),
      "이다."
    );
    appendOptionLine(
      lines,
      "자산 관심은 ",
      optionLabels(onboarding.assetTopics()),
      "이다."
    );
    return String.join("\n", lines);
  }

  public String buildEmbeddingHash(String embeddingText) {
    return sha256Hex(value(embeddingText));
  }

  private void appendOptionLine(
    List<String> lines,
    String prefix,
    List<String> labels,
    String suffix
  ) {
    if (labels.isEmpty()) {
      return;
    }
    lines.add(prefix + String.join(", ", labels) + suffix);
  }

  private List<SelectedOptionResponse> roles(OnboardingResponse onboarding) {
    if (onboarding.jobCategories() == null) {
      return List.of();
    }
    return onboarding.jobCategories().roles();
  }

  private List<SelectedOptionResponse> industries(
    OnboardingResponse onboarding
  ) {
    if (onboarding.jobCategories() == null) {
      return List.of();
    }
    return onboarding.jobCategories().industries();
  }

  private List<String> optionLabels(List<SelectedOptionResponse> options) {
    if (options == null || options.isEmpty()) {
      return List.of();
    }

    return options
      .stream()
      .map(this::optionLabel)
      .map(this::normalizeWhitespace)
      .filter(label -> !label.isBlank())
      .sorted()
      .distinct()
      .toList();
  }

  private String optionLabel(SelectedOptionResponse option) {
    if (option == null) {
      return "";
    }
    String label = value(option.label());
    return label.isBlank() ? value(option.code()) : label;
  }

  private String labelCareerStatus(String careerStatus) {
    String normalized = value(careerStatus).toUpperCase(Locale.ROOT);
    return CAREER_STATUS_LABELS.getOrDefault(normalized, normalized);
  }

  private String normalizeWhitespace(String value) {
    return value(value).replaceAll("\\s+", " ");
  }

  private String value(String value) {
    return value == null ? "" : value.trim();
  }

  private String sha256Hex(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
      StringBuilder builder = new StringBuilder(hash.length * 2);
      for (byte item : hash) {
        builder.append("%02x".formatted(item));
      }
      return builder.toString();
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is not available.", exception);
    }
  }

  public record BuiltProfileText(String embeddingText, String embeddingHash) {}
}
