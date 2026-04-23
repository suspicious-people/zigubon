package zigubon.backend.domain.auth.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import zigubon.backend.global.entity.BaseTimeEntity;

@Getter
@Entity
@Table(name = "users")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User extends BaseTimeEntity {

  @Id
  @Column(name = "id", nullable = false, updatable = false)
  private UUID id;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 20)
  private UserStatus status;

  @Enumerated(EnumType.STRING)
  @Column(name = "user_role", nullable = false, length = 20)
  private UserRole userRole;

  private User(UUID id, UserStatus status, UserRole userRole) {
    this.id = id;
    this.status = status;
    this.userRole = userRole;
  }

  public static User createDefaultUser() {
    return new User(UUID.randomUUID(), UserStatus.ACTIVE, UserRole.USER);
  }
}
