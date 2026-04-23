package zigubon.backend.domain.auth.service;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.user.OAuth2User;
import zigubon.backend.domain.auth.dto.response.SocialLinkConfirmResponse;
import zigubon.backend.domain.auth.dto.response.SocialLoginResult;
import zigubon.backend.domain.auth.dto.response.UserSummaryResponse;
import zigubon.backend.domain.auth.entity.SocialProvider;
import zigubon.backend.domain.auth.entity.User;
import zigubon.backend.domain.auth.entity.UserProfile;
import zigubon.backend.domain.auth.entity.UserSocialAccount;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.auth.repository.UserProfileRepository;
import zigubon.backend.domain.auth.repository.UserRepository;
import zigubon.backend.domain.auth.repository.UserSocialAccountRepository;

@Service
public class SocialAuthService {

  private final UserRepository userRepository;
  private final UserProfileRepository userProfileRepository;
  private final UserSocialAccountRepository userSocialAccountRepository;
  private final JwtTokenProvider jwtTokenProvider;

  public SocialAuthService(
    UserRepository userRepository,
    UserProfileRepository userProfileRepository,
    UserSocialAccountRepository userSocialAccountRepository,
    JwtTokenProvider jwtTokenProvider
  ) {
    this.userRepository = userRepository;
    this.userProfileRepository = userProfileRepository;
    this.userSocialAccountRepository = userSocialAccountRepository;
    this.jwtTokenProvider = jwtTokenProvider;
  }

  @Transactional
  public SocialLoginResult loginWithProvider(
    String registrationId,
    OAuth2User oauth2User
  ) {
    SocialProvider provider = resolveProvider(registrationId);
    SocialUserAttributes attributes = extractAttributes(provider, oauth2User);

    return userSocialAccountRepository
      .findByProviderAndProviderUserId(provider, attributes.providerUserId())
      .map(account -> {
        User user = account.getUser();
        return new SocialLoginResult(
          providerToClientValue(provider),
          user.getId().toString(),
          user.getUserRole().name(),
          false
        );
      })
      .orElseGet(() ->
        createNewSocialUser(
          provider,
          attributes.providerUserId(),
          attributes.providerEmail()
        )
      );
  }

  private SocialLoginResult createNewSocialUser(
    SocialProvider provider,
    String providerUserId,
    String providerEmail
  ) {
    User newUser = userRepository.save(User.createDefaultUser());
    userSocialAccountRepository.save(
      UserSocialAccount.create(
        newUser,
        provider,
        providerUserId,
        providerEmail
      )
    );

    return new SocialLoginResult(
      providerToClientValue(provider),
      newUser.getId().toString(),
      newUser.getUserRole().name(),
      true
    );
  }

  private SocialProvider resolveProvider(String registrationId) {
    if (registrationId == null) {
      throw new IllegalArgumentException("registrationId is required.");
    }

    try {
      return SocialProvider.valueOf(registrationId.toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new IllegalArgumentException(
        "Unsupported social provider: " + registrationId
      );
    }
  }

  private SocialUserAttributes extractAttributes(
    SocialProvider provider,
    OAuth2User oauth2User
  ) {
    return switch (provider) {
      case GOOGLE -> new SocialUserAttributes(
        resolveRequiredAttribute(oauth2User, "sub"),
        resolveOptionalAttribute(oauth2User, "email")
      );
      case KAKAO -> new SocialUserAttributes(
        resolveRequiredAttribute(oauth2User, "id"),
        resolveNestedOptionalAttribute(oauth2User, "kakao_account", "email")
      );
      case NAVER -> new SocialUserAttributes(
        resolveNestedRequiredAttribute(oauth2User, "response", "id"),
        resolveNestedOptionalAttribute(oauth2User, "response", "email")
      );
      default -> throw new IllegalArgumentException(
        "Unsupported social provider: " + provider
      );
    };
  }

  private String providerToClientValue(SocialProvider provider) {
    return provider.name().toLowerCase(Locale.ROOT);
  }

  private String resolveRequiredAttribute(OAuth2User oauth2User, String key) {
    Object value = oauth2User.getAttribute(key);
    if (value == null) {
      throw new IllegalStateException(
        "Missing OAuth2 user attribute: " + key
      );
    }
    return String.valueOf(value);
  }

  private String resolveOptionalAttribute(OAuth2User oauth2User, String key) {
    Object value = oauth2User.getAttribute(key);
    if (value == null) return null;
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }

  private String resolveNestedOptionalAttribute(
    OAuth2User oauth2User,
    String parentKey,
    String nestedKey
  ) {
    Object parent = oauth2User.getAttribute(parentKey);
    if (!(parent instanceof Map<?, ?> parentMap)) return null;
    Object value = parentMap.get(nestedKey);
    if (value == null) return null;
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }

  private String resolveNestedRequiredAttribute(
    OAuth2User oauth2User,
    String parentKey,
    String nestedKey
  ) {
    String value = resolveNestedOptionalAttribute(oauth2User, parentKey, nestedKey);
    if (value == null) {
      throw new IllegalStateException(
        "Missing OAuth2 user attribute: " + parentKey + "." + nestedKey
      );
    }
    return value;
  }

  private record SocialUserAttributes(String providerUserId, String providerEmail) {}

  @Transactional(readOnly = true)
  public UserSummaryResponse getUserSummary(UUID userId) {
    User user = userRepository
      .findById(userId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found.")
      );

    UserProfile profile = userProfileRepository.findById(userId).orElse(null);

    return new UserSummaryResponse(
      user.getId().toString(),
      user.getUserRole().name(),
      profile != null ? profile.getAgeGroup() : null,
      profile != null ? profile.getCareerStatus() : null
    );
  }

  @Transactional
  public SocialLinkConfirmResponse linkSocialAccountToExistingUser(
    UUID sourceUserId,
    String sourceProviderValue,
    UUID targetUserId,
    String sourceAccessToken
  ) {
    validateSourceAccessToken(sourceUserId, sourceAccessToken);

    SocialProvider sourceProvider = resolveProviderForRequest(sourceProviderValue);

    UserSocialAccount sourceAccount = userSocialAccountRepository
      .findByUserIdAndProvider(sourceUserId, sourceProvider)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "연결할 소셜 계정 정보를 찾을 수 없습니다."
        )
      );

    User targetUser = userRepository
      .findById(targetUserId)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.NOT_FOUND,
          "기존 사용자 계정을 찾을 수 없습니다."
        )
      );

    if (
      !sourceUserId.equals(targetUserId) &&
      userSocialAccountRepository.existsByUserIdAndProvider(
        targetUserId,
        sourceProvider
      )
    ) {
      throw new ResponseStatusException(
        HttpStatus.CONFLICT,
        "대상 계정에 이미 같은 소셜 제공자가 연결되어 있습니다."
      );
    }

    sourceAccount.reassignUser(targetUser);
    userSocialAccountRepository.save(sourceAccount);

    if (!sourceUserId.equals(targetUserId)) {
      long remainingLinkedAccounts = userSocialAccountRepository.countByUserId(
        sourceUserId
      );
      if (remainingLinkedAccounts == 0) {
        userRepository.deleteById(sourceUserId);
      }
    }

    return new SocialLinkConfirmResponse(
      targetUser.getId().toString(),
      targetUser.getUserRole().name(),
      sourceProvider.name().toLowerCase(Locale.ROOT),
      jwtTokenProvider.generateAccessToken(
        targetUser.getId().toString(),
        targetUser.getUserRole().name()
      )
    );
  }

  private SocialProvider resolveProviderForRequest(String sourceProviderValue) {
    try {
      return resolveProvider(sourceProviderValue);
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "지원하지 않는 소셜 제공자입니다."
      );
    }
  }

  private void validateSourceAccessToken(UUID sourceUserId, String sourceAccessToken) {
    if (sourceAccessToken == null || sourceAccessToken.isBlank()) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "sourceAccessToken is required."
      );
    }

    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(
      sourceAccessToken
    );
    if (!sourceUserId.toString().equals(principal.userId())) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "sourceAccessToken does not match sourceUserId."
      );
    }
  }
}
