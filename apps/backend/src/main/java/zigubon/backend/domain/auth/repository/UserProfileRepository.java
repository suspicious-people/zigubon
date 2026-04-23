package zigubon.backend.domain.auth.repository;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import zigubon.backend.domain.auth.entity.UserProfile;

public interface UserProfileRepository extends JpaRepository<UserProfile, UUID> {}
