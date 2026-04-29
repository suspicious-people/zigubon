package zigubon.backend.domain.ai.repository;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import zigubon.backend.domain.ai.entity.TtsAudioCache;

public interface TtsAudioCacheRepository extends JpaRepository<TtsAudioCache, Long> {
  Optional<TtsAudioCache> findByCacheKey(String cacheKey);
}
