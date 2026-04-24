package zigubon.backend.domain.auth.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class JwtTokenProvider {

  private final SecretKey secretKey;
  private final long expirationSeconds;

  public JwtTokenProvider(
    @Value("${app.auth.jwt-secret}") String secret,
    @Value("${app.auth.jwt-expiration-seconds}") long expirationSeconds
  ) {
    String normalizedSecret = ensureMinLength(secret);
    this.secretKey = Keys.hmacShaKeyFor(
      normalizedSecret.getBytes(StandardCharsets.UTF_8)
    );
    this.expirationSeconds = expirationSeconds;
  }

  public String generateAccessToken(String userId, String role) {
    Instant now = Instant.now();
    Instant expiresAt = now.plusSeconds(expirationSeconds);

    return Jwts
      .builder()
      .subject(userId)
      .claim("role", role)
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
    Instant expiresAt = now.plusSeconds(expirationSeconds);

    return Jwts
      .builder()
      .subject(pendingUserId)
      .claim("role", role)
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

  public JwtPrincipal parseAccessToken(String token) {
    try {
      Claims claims = Jwts
        .parser()
        .verifyWith(secretKey)
        .build()
        .parseSignedClaims(token)
        .getPayload();

      String userId = claims.getSubject();
      Object roleClaim = claims.get("role");
      String role = roleClaim == null ? null : String.valueOf(roleClaim);
      boolean signupPending = Boolean.TRUE.equals(claims.get("signup_pending"));
      String provider = getOptionalClaim(claims, "provider");
      String providerUserId = getOptionalClaim(claims, "provider_user_id");
      String providerEmail = getOptionalClaim(claims, "provider_email");
      String providerNickname = getOptionalClaim(claims, "provider_nickname");

      if (userId == null || userId.isBlank() || role == null || role.isBlank()) {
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
    } catch (JwtException | IllegalArgumentException exception) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Invalid or expired access token."
      );
    }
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
}
