package zigubon.backend.domain.auth.repository;

import java.util.Optional;
import java.util.UUID;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import zigubon.backend.domain.auth.entity.SocialProvider;
import zigubon.backend.domain.auth.entity.UserSocialAccount;

public interface UserSocialAccountRepository
  extends JpaRepository<UserSocialAccount, UUID> {
  Optional<UserSocialAccount> findByProviderAndProviderUserId(
    SocialProvider provider,
    String providerUserId
  );

  Optional<UserSocialAccount> findByUserIdAndProvider(
    UUID userId,
    SocialProvider provider
  );

  Optional<UserSocialAccount> findFirstByUserId(UUID userId);

  List<UserSocialAccount> findAllByUserId(UUID userId);

  boolean existsByUserIdAndProvider(UUID userId, SocialProvider provider);

  long countByUserId(UUID userId);
}
