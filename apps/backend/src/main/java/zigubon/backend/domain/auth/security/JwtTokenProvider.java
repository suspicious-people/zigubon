package zigubon.backend.domain.auth.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class JwtTokenProvider {

  private static final String CLAIM_ROLE = "role";
  private static final String CLAIM_TOKEN_TYPE = "token_type";
  private static final String TOKEN_TYPE_ACCESS = "access";
  private static final String TOKEN_TYPE_REFRESH = "refresh";

  private final SecretKey secretKey;
  private final long accessExpirationSeconds;
  private final long refreshExpirationSeconds;

  public JwtTokenProvider(
    @Value("${app.auth.jwt-secret}") String secret,
    @Value("${app.auth.jwt-expiration-seconds}") long accessExpirationSeconds,
    @Value("${app.auth.jwt-refresh-expiration-seconds}") long refreshExpirationSeconds
  ) {
    String normalizedSecret = ensureMinLength(secret);
    this.secretKey = Keys.hmacShaKeyFor(
      normalizedSecret.getBytes(StandardCharsets.UTF_8)
    );
    this.accessExpirationSeconds = accessExpirationSeconds;
    this.refreshExpirationSeconds = refreshExpirationSeconds;
  }

  public String generateAccessToken(String userId, String role) {
    Instant now = Instant.now();
    Instant expiresAt = now.plusSeconds(accessExpirationSeconds);

    return Jwts
      .builder()
      .subject(userId)
      .claim(CLAIM_ROLE, role)
      .claim(CLAIM_TOKEN_TYPE, TOKEN_TYPE_ACCESS)
      .issuedAt(Date.from(now))
      .expiration(Date.from(expiresAt))
      .signWith(secretKey)
      .compact();
  }

  public String generateSignupPendingToken(
    String pendingUserId,
    String role,
    String provider,
    String providerUserId,
    String providerEmail,
    String providerNickname
  ) {
    Instant now = Instant.now();
    Instant expiresAt = now.plusSeconds(accessExpirationSeconds);

    return Jwts
      .builder()
      .subject(pendingUserId)
      .claim(CLAIM_ROLE, role)
      .claim(CLAIM_TOKEN_TYPE, TOKEN_TYPE_ACCESS)
      .claim("signup_pending", true)
      .claim("provider", provider)
      .claim("provider_user_id", providerUserId)
      .claim("provider_email", providerEmail)
      .claim("provider_nickname", providerNickname)
      .issuedAt(Date.from(now))
      .expiration(Date.from(expiresAt))
      .signWith(secretKey)
      .compact();
  }

  public String generateRefreshToken(String userId, String role, String tokenId) {
    Instant now = Instant.now();
    Instant expiresAt = now.plusSeconds(refreshExpirationSeconds);

    return Jwts
      .builder()
      .subject(userId)
      .claim(CLAIM_ROLE, role)
      .claim(CLAIM_TOKEN_TYPE, TOKEN_TYPE_REFRESH)
      .id(tokenId == null || tokenId.isBlank() ? UUID.randomUUID().toString() : tokenId)
      .issuedAt(Date.from(now))
      .expiration(Date.from(expiresAt))
      .signWith(secretKey)
      .compact();
  }

  public JwtPrincipal parseAccessToken(String token) {
    try {
      Claims claims = parseClaims(token);

      String userId = claims.getSubject();
      Object roleClaim = claims.get(CLAIM_ROLE);
      String role = roleClaim == null ? null : String.valueOf(roleClaim);
      String tokenType = getOptionalClaim(claims, CLAIM_TOKEN_TYPE);
      boolean signupPending = Boolean.TRUE.equals(claims.get("signup_pending"));
      String provider = getOptionalClaim(claims, "provider");
      String providerUserId = getOptionalClaim(claims, "provider_user_id");
      String providerEmail = getOptionalClaim(claims, "provider_email");
      String providerNickname = getOptionalClaim(claims, "provider_nickname");

      if (
        userId == null ||
        userId.isBlank() ||
        role == null ||
        role.isBlank() ||
        TOKEN_TYPE_REFRESH.equals(tokenType)
      ) {
        throw new ResponseStatusException(
          HttpStatus.UNAUTHORIZED,
          "Invalid access token."
        );
      }

      return new JwtPrincipal(
        userId,
        role,
        signupPending,
        provider,
        providerUserId,
        providerEmail,
        providerNickname
      );
    } catch (ResponseStatusException exception) {
      throw exception;
    } catch (JwtException | IllegalArgumentException exception) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Invalid or expired access token."
      );
    }
  }

  public RefreshPrincipal parseRefreshToken(String token) {
    try {
      Claims claims = parseClaims(token);

      String userId = claims.getSubject();
      Object roleClaim = claims.get(CLAIM_ROLE);
      String role = roleClaim == null ? null : String.valueOf(roleClaim);
      String tokenType = getOptionalClaim(claims, CLAIM_TOKEN_TYPE);
      String tokenId = claims.getId();

      if (
        userId == null ||
        userId.isBlank() ||
        role == null ||
        role.isBlank() ||
        !TOKEN_TYPE_REFRESH.equals(tokenType) ||
        tokenId == null ||
        tokenId.isBlank()
      ) {
        throw new ResponseStatusException(
          HttpStatus.UNAUTHORIZED,
          "Invalid refresh token."
        );
      }

      return new RefreshPrincipal(userId, role, tokenId);
    } catch (ResponseStatusException exception) {
      throw exception;
    } catch (JwtException | IllegalArgumentException exception) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Invalid or expired refresh token."
      );
    }
  }

  public long getAccessExpirationSeconds() {
    return accessExpirationSeconds;
  }

  public long getRefreshExpirationSeconds() {
    return refreshExpirationSeconds;
  }

  private Claims parseClaims(String token) {
    return Jwts
      .parser()
      .verifyWith(secretKey)
      .build()
      .parseSignedClaims(token)
      .getPayload();
  }

  private String getOptionalClaim(Claims claims, String key) {
    Object value = claims.get(key);
    if (value == null) return null;
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }

  private String ensureMinLength(String secret) {
    String value = secret == null ? "" : secret.trim();
    if (value.length() >= 32) {
      return value;
    }

    StringBuilder builder = new StringBuilder(value);
    while (builder.length() < 32) {
      builder.append("0");
    }
    return builder.toString();
  }

  public record JwtPrincipal(
    String userId,
    String role,
    boolean signupPending,
    String provider,
    String providerUserId,
    String providerEmail,
    String providerNickname
  ) {}

  public record RefreshPrincipal(String userId, String role, String tokenId) {}
}
