package zigubon.backend.domain.auth.service;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.user.OAuth2User;
import zigubon.backend.domain.auth.dto.request.SignupOnboardingRequest;
import zigubon.backend.domain.auth.dto.response.MySocialAccountResponse;
import zigubon.backend.domain.auth.dto.response.SocialLinkConfirmResponse;
import zigubon.backend.domain.auth.dto.response.SocialLoginResult;
import zigubon.backend.domain.auth.dto.response.UserSummaryResponse;
import zigubon.backend.domain.auth.entity.SocialProvider;
import zigubon.backend.domain.auth.entity.User;
import zigubon.backend.domain.auth.entity.UserSocialAccount;
import zigubon.backend.domain.auth.security.JwtTokenProvider;
import zigubon.backend.domain.auth.repository.UserRepository;
import zigubon.backend.domain.auth.repository.UserSocialAccountRepository;

@Service
public class SocialAuthService {

  private static final String ATTR_NICKNAME = "nickname";
  private static final String ATTR_RESPONSE = "response";

  private final UserRepository userRepository;
  private final UserSocialAccountRepository userSocialAccountRepository;
  private final JwtTokenProvider jwtTokenProvider;
  private final OnboardingService onboardingService;

  public SocialAuthService(
    UserRepository userRepository,
    UserSocialAccountRepository userSocialAccountRepository,
    JwtTokenProvider jwtTokenProvider,
    OnboardingService onboardingService
  ) {
    this.userRepository = userRepository;
    this.userSocialAccountRepository = userSocialAccountRepository;
    this.jwtTokenProvider = jwtTokenProvider;
    this.onboardingService = onboardingService;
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
        account.updateProviderProfile(
          attributes.providerEmail(),
          attributes.providerNickname()
        );
        User user = account.getUser();
        return new SocialLoginResult(
          providerToClientValue(provider),
          user.getId().toString(),
          user.getUserRole().name(),
          false,
          null,
          null,
          null
        );
      })
      .orElseGet(() ->
        createPendingSocialLoginResult(
          provider,
          attributes.providerUserId(),
          attributes.providerEmail(),
          attributes.providerNickname()
        )
      );
  }

  private SocialLoginResult createPendingSocialLoginResult(
    SocialProvider provider,
    String providerUserId,
    String providerEmail,
    String providerNickname
  ) {
    String pendingUserId = UUID.randomUUID().toString();

    return new SocialLoginResult(
      providerToClientValue(provider),
      pendingUserId,
      "USER",
      true,
      providerUserId,
      providerEmail,
      providerNickname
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
        resolveOptionalAttribute(oauth2User, "email"),
        resolveFirstOptionalAttribute(oauth2User, "name", "given_name")
      );
      case KAKAO -> new SocialUserAttributes(
        resolveRequiredAttribute(oauth2User, "id"),
        null,
        resolveFirstNonBlank(
          resolveDeepNestedOptionalAttribute(
            oauth2User,
            "kakao_account",
            "profile",
            ATTR_NICKNAME
          ),
          resolveNestedOptionalAttribute(
            oauth2User,
            "kakao_account",
            "profile_nickname"
          ),
          resolveNestedOptionalAttribute(oauth2User, "properties", ATTR_NICKNAME)
        )
      );
      case NAVER -> new SocialUserAttributes(
        resolveNestedRequiredAttribute(oauth2User, ATTR_RESPONSE, "id"),
        resolveNestedOptionalAttribute(oauth2User, ATTR_RESPONSE, "email"),
        resolveNestedFirstOptionalAttribute(oauth2User, ATTR_RESPONSE, ATTR_NICKNAME, "name")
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

  private String resolveFirstOptionalAttribute(
    OAuth2User oauth2User,
    String... keys
  ) {
    if (keys == null) return null;
    for (String key : keys) {
      if (key == null || key.isBlank()) continue;
      String value = resolveOptionalAttribute(oauth2User, key);
      if (value != null) return value;
    }
    return null;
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

  private String resolveNestedFirstOptionalAttribute(
    OAuth2User oauth2User,
    String parentKey,
    String... nestedKeys
  ) {
    if (nestedKeys == null) return null;
    for (String nestedKey : nestedKeys) {
      if (nestedKey == null || nestedKey.isBlank()) continue;
      String value = resolveNestedOptionalAttribute(oauth2User, parentKey, nestedKey);
      if (value != null) return value;
    }
    return null;
  }

  private String resolveDeepNestedOptionalAttribute(
    OAuth2User oauth2User,
    String parentKey,
    String firstNestedKey,
    String secondNestedKey
  ) {
    Object parent = oauth2User.getAttribute(parentKey);
    if (!(parent instanceof Map<?, ?> parentMap)) return null;
    Object firstNested = parentMap.get(firstNestedKey);
    if (!(firstNested instanceof Map<?, ?> firstNestedMap)) return null;
    Object value = firstNestedMap.get(secondNestedKey);
    if (value == null) return null;
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }

  private String resolveFirstNonBlank(String... values) {
    if (values == null) return null;
    for (String value : values) {
      if (value != null && !value.isBlank()) {
        return value;
      }
    }
    return null;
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

  private record SocialUserAttributes(
    String providerUserId,
    String providerEmail,
    String providerNickname
  ) {}

  @Transactional(readOnly = true)
  public UserSummaryResponse getUserSummary(UUID userId, String providerValue) {
    User user = userRepository
      .findById(userId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found.")
      );

    UserSocialAccount socialAccount = resolveSummarySocialAccount(
      userId,
      providerValue
    );

    return new UserSummaryResponse(
      user.getUserRole().name(),
      socialAccount != null ? socialAccount.getProviderEmail() : null,
      socialAccount != null ? socialAccount.getProviderNickname() : null
    );
  }

  private UserSocialAccount resolveSummarySocialAccount(
    UUID userId,
    String providerValue
  ) {
    if (providerValue != null && !providerValue.isBlank()) {
      SocialProvider provider = resolveProviderForRequest(providerValue);
      return userSocialAccountRepository
        .findByUserIdAndProvider(userId, provider)
        .orElse(null);
    }

    return userSocialAccountRepository.findFirstByUserId(userId).orElse(null);
  }

  @Transactional(readOnly = true)
  public List<MySocialAccountResponse> getMySocialAccounts(UUID userId) {
    List<UserSocialAccount> socialAccounts = userSocialAccountRepository.findAllByUserId(
      userId
    );

    return Arrays
      .stream(SocialProvider.values())
      .map(provider -> {
        UserSocialAccount account = socialAccounts
          .stream()
          .filter(socialAccount -> socialAccount.getProvider() == provider)
          .findFirst()
          .orElse(null);

        return new MySocialAccountResponse(
          providerToClientValue(provider),
          account != null,
          account != null ? account.getProviderNickname() : null
        );
      })
      .toList();
  }

  @Transactional
  public MySocialAccountResponse linkOAuthAccountToUser(
    UUID userId,
    String registrationId,
    OAuth2User oauth2User
  ) {
    User targetUser = userRepository
      .findById(userId)
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found.")
      );
    SocialProvider provider = resolveProviderForRequest(registrationId);
    SocialUserAttributes attributes = extractAttributes(provider, oauth2User);

    UserSocialAccount existingProviderAccount = userSocialAccountRepository
      .findByProviderAndProviderUserId(provider, attributes.providerUserId())
      .orElse(null);

    if (existingProviderAccount != null) {
      if (!existingProviderAccount.getUser().getId().equals(targetUser.getId())) {
        throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "이미 다른 계정에 연결된 소셜 계정입니다."
        );
      }
      existingProviderAccount.updateProviderProfile(
        attributes.providerEmail(),
        attributes.providerNickname()
      );
      userSocialAccountRepository.save(existingProviderAccount);
      return toMySocialAccountResponse(provider, existingProviderAccount);
    }

    UserSocialAccount existingUserProviderAccount = userSocialAccountRepository
      .findByUserIdAndProvider(userId, provider)
      .orElse(null);

    if (existingUserProviderAccount != null) {
      throw new ResponseStatusException(
        HttpStatus.CONFLICT,
        "현재 계정에 이미 같은 소셜 제공자가 연결되어 있습니다."
      );
    }

    UserSocialAccount linkedAccount = userSocialAccountRepository.save(
      UserSocialAccount.create(
        targetUser,
        provider,
        attributes.providerUserId(),
        attributes.providerEmail(),
        attributes.providerNickname()
      )
    );

    return toMySocialAccountResponse(provider, linkedAccount);
  }

  @Transactional
  public void unlinkMySocialAccount(UUID userId, String providerValue) {
    SocialProvider provider = resolveProviderForRequest(providerValue);
    UserSocialAccount socialAccount = userSocialAccountRepository
      .findByUserIdAndProvider(userId, provider)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.NOT_FOUND,
          "연동된 소셜 계정을 찾을 수 없습니다."
        )
      );

    if (userSocialAccountRepository.countByUserId(userId) <= 1) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "최소 하나의 소셜 계정은 유지해야 합니다."
      );
    }

    userSocialAccountRepository.delete(socialAccount);
  }

  private MySocialAccountResponse toMySocialAccountResponse(
    SocialProvider provider,
    UserSocialAccount account
  ) {
    return new MySocialAccountResponse(
      providerToClientValue(provider),
      true,
      account.getProviderNickname()
    );
  }

  @Transactional
  public SocialLinkConfirmResponse completeSocialSignup(
    String sourceAccessToken,
    SignupOnboardingRequest onboarding
  ) {
    if (sourceAccessToken == null || sourceAccessToken.isBlank()) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "sourceAccessToken is required."
      );
    }

    JwtTokenProvider.JwtPrincipal principal = jwtTokenProvider.parseAccessToken(
      sourceAccessToken
    );
    if (!principal.signupPending()) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "sourceAccessToken is not pending signup token."
      );
    }

    SocialProvider provider = resolveProviderForRequest(principal.provider());
    String providerUserId = requireText(
      principal.providerUserId(),
      "providerUserId is required."
    );

    UserSocialAccount existingAccount = userSocialAccountRepository
      .findByProviderAndProviderUserId(provider, providerUserId)
      .orElse(null);

    if (existingAccount != null) {
      User existingUser = existingAccount.getUser();
      existingAccount.updateProviderProfile(
        principal.providerEmail(),
        principal.providerNickname()
      );
      userSocialAccountRepository.save(existingAccount);
      onboardingService.saveSignupOnboarding(existingUser.getId(), onboarding);
      return new SocialLinkConfirmResponse(
        existingUser.getId().toString(),
        existingUser.getUserRole().name(),
        providerToClientValue(provider)
      );
    }

    User newUser = userRepository.saveAndFlush(User.createDefaultUser());
    userSocialAccountRepository.save(
      UserSocialAccount.create(
        newUser,
        provider,
        providerUserId,
        principal.providerEmail(),
        principal.providerNickname()
      )
    );
    onboardingService.saveSignupOnboarding(newUser.getId(), onboarding);

    return new SocialLinkConfirmResponse(
      newUser.getId().toString(),
      newUser.getUserRole().name(),
      providerToClientValue(provider)
    );
  }

  @Transactional
  public SocialLinkConfirmResponse linkSocialAccountToExistingUser(
    UUID sourceUserId,
    String sourceProviderValue,
    UUID targetUserId,
    String sourceAccessToken
  ) {
    JwtTokenProvider.JwtPrincipal principal = validateSourceAccessToken(
      sourceUserId,
      sourceAccessToken
    );

    SocialProvider sourceProvider = resolveProviderForRequest(sourceProviderValue);

    User targetUser = userRepository
      .findById(targetUserId)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.NOT_FOUND,
          "기존 사용자 계정을 찾을 수 없습니다."
        )
      );

    if (principal.signupPending()) {
      return linkPendingSocialAccountToTargetUser(
        principal,
        sourceProvider,
        targetUser
      );
    }

    UserSocialAccount sourceAccount = userSocialAccountRepository
      .findByUserIdAndProvider(sourceUserId, sourceProvider)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "연결할 소셜 계정 정보를 찾을 수 없습니다."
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
      sourceProvider.name().toLowerCase(Locale.ROOT)
    );
  }

  private SocialLinkConfirmResponse linkPendingSocialAccountToTargetUser(
    JwtTokenProvider.JwtPrincipal principal,
    SocialProvider sourceProvider,
    User targetUser
  ) {
    String pendingProvider = principal.provider();
    if (
      pendingProvider == null ||
      !sourceProvider.name().equalsIgnoreCase(pendingProvider)
    ) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "sourceProvider does not match pending token."
      );
    }

    String providerUserId = requireText(
      principal.providerUserId(),
      "providerUserId is required."
    );

    UserSocialAccount existingSocialAccount = userSocialAccountRepository
      .findByProviderAndProviderUserId(sourceProvider, providerUserId)
      .orElse(null);

    if (existingSocialAccount != null) {
      if (!existingSocialAccount.getUser().getId().equals(targetUser.getId())) {
        throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "해당 소셜 계정은 이미 다른 사용자와 연결되어 있습니다."
        );
      }
      existingSocialAccount.updateProviderProfile(
        principal.providerEmail(),
        principal.providerNickname()
      );
      userSocialAccountRepository.save(existingSocialAccount);
    } else {
      if (
        userSocialAccountRepository.existsByUserIdAndProvider(
          targetUser.getId(),
          sourceProvider
        )
      ) {
        throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "대상 계정에 이미 같은 소셜 제공자가 연결되어 있습니다."
        );
      }

      userSocialAccountRepository.save(
        UserSocialAccount.create(
          targetUser,
          sourceProvider,
          providerUserId,
          principal.providerEmail(),
          principal.providerNickname()
        )
      );
    }

    return new SocialLinkConfirmResponse(
      targetUser.getId().toString(),
      targetUser.getUserRole().name(),
      sourceProvider.name().toLowerCase(Locale.ROOT)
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

  private JwtTokenProvider.JwtPrincipal validateSourceAccessToken(
    UUID sourceUserId,
    String sourceAccessToken
  ) {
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

    return principal;
  }

  private String requireText(String value, String errorMessage) {
    if (value == null || value.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, errorMessage);
    }
    return value;
  }
}
