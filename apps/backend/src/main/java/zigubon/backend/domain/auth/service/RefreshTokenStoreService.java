package zigubon.backend.domain.auth.service;

import java.time.Duration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class RefreshTokenStoreService {

  private static final String REFRESH_TOKEN_KEY_PREFIX = "auth:refresh:";

  private final StringRedisTemplate redisTemplate;

  public RefreshTokenStoreService(StringRedisTemplate redisTemplate) {
    this.redisTemplate = redisTemplate;
  }

  public void save(String tokenId, String userId, long ttlSeconds) {
    redisTemplate
      .opsForValue()
      .set(
        buildKey(tokenId),
        userId,
        Duration.ofSeconds(Math.max(1, ttlSeconds))
      );
  }

  public boolean matches(String tokenId, String userId) {
    String storedUserId = redisTemplate.opsForValue().get(buildKey(tokenId));
    return userId != null && userId.equals(storedUserId);
  }

  public void delete(String tokenId) {
    redisTemplate.delete(buildKey(tokenId));
  }

  private String buildKey(String tokenId) {
    return REFRESH_TOKEN_KEY_PREFIX + tokenId;
  }
}
