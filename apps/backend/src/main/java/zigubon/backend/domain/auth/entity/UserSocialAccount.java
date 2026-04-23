package zigubon.backend.domain.auth.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@Entity
@Table(name = "user_social_accounts")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserSocialAccount {

  @Id
  @Column(name = "id", nullable = false, updatable = false)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "user_id", nullable = false)
  private User user;

  @Enumerated(EnumType.STRING)
  @Column(name = "provider", nullable = false, length = 20)
  private SocialProvider provider;

  @Column(name = "provider_user_id", nullable = false, length = 255)
  private String providerUserId;

  @Column(name = "provider_email", length = 255)
  private String providerEmail;

  private UserSocialAccount(
    UUID id,
    User user,
    SocialProvider provider,
    String providerUserId,
    String providerEmail
  ) {
    this.id = id;
    this.user = user;
    this.provider = provider;
    this.providerUserId = providerUserId;
    this.providerEmail = providerEmail;
  }

  public static UserSocialAccount create(
    User user,
    SocialProvider provider,
    String providerUserId,
    String providerEmail
  ) {
    return new UserSocialAccount(
      UUID.randomUUID(),
      user,
      provider,
      providerUserId,
      providerEmail
    );
  }

  public void reassignUser(User user) {
    this.user = user;
  }
}
