package zigubon.backend.domain.auth.repository;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import zigubon.backend.domain.auth.entity.User;

public interface UserRepository extends JpaRepository<User, UUID> {}
