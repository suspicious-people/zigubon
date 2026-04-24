package zigubon.backend.domain.auth.service;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.auth.security.JwtTokenProvider;

@Service
public class AuthSessionService {

  private final JwtTokenProvider jwtTokenProvider;
  private final RefreshTokenStoreService refreshTokenStoreService;

  public AuthSessionService(
    JwtTokenProvider jwtTokenProvider,
    RefreshTokenStoreService refreshTokenStoreService
  ) {
    this.jwtTokenProvider = jwtTokenProvider;
    this.refreshTokenStoreService = refreshTokenStoreService;
  }

  public AuthSession issueMemberSession(String userId, String userRole) {
    String accessToken = jwtTokenProvider.generateAccessToken(userId, userRole);

    String refreshTokenId = UUID.randomUUID().toString();
    String refreshToken = jwtTokenProvider.generateRefreshToken(
      userId,
      userRole,
      refreshTokenId
    );
    refreshTokenStoreService.save(
      refreshTokenId,
      userId,
      jwtTokenProvider.getRefreshExpirationSeconds()
    );

    return new AuthSession(userId, userRole, accessToken, refreshToken);
  }

  public AuthSession refreshSession(String refreshToken) {
    JwtTokenProvider.RefreshPrincipal principal = jwtTokenProvider.parseRefreshToken(
      refreshToken
    );

    if (!refreshTokenStoreService.matches(principal.tokenId(), principal.userId())) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Refresh token is revoked or expired."
      );
    }

    refreshTokenStoreService.delete(principal.tokenId());
    return issueMemberSession(principal.userId(), principal.role());
  }

  public void revokeRefreshTokenQuietly(String refreshToken) {
    if (refreshToken == null || refreshToken.isBlank()) {
      return;
    }

    try {
      JwtTokenProvider.RefreshPrincipal principal = jwtTokenProvider.parseRefreshToken(
        refreshToken
      );
      refreshTokenStoreService.delete(principal.tokenId());
    } catch (ResponseStatusException ignored) {
      // Cookie cleanup should still proceed even when token parsing fails.
    }
  }

  public record AuthSession(
    String userId,
    String userRole,
    String accessToken,
    String refreshToken
  ) {}
}
