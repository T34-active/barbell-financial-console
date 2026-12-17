package com.pbfc.console.auth;

import com.pbfc.console.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

  private final SecretKey key;
  private final Duration ttl;

  public JwtService(AppProperties properties) {
    AppProperties.Jwt jwt = properties.jwt();
    String secret = jwt == null ? null : jwt.secret();
    if (secret == null || secret.length() < 32) {
      throw new IllegalStateException("APP_JWT_SECRET 必须至少 32 个字符");
    }
    this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    this.ttl = jwt.ttl() == null ? Duration.ofDays(7) : jwt.ttl();
  }

  public IssuedToken issue(AppUser user) {
    Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
    Instant expiresAt = now.plus(ttl);
    String token = Jwts.builder()
        .subject(user.getUsername())
        .claim("uid", user.getId())
        .claim("ver", user.getTokenVersion())
        .issuedAt(Date.from(now))
        .expiration(Date.from(expiresAt))
        .signWith(key)
        .compact();
    return new IssuedToken(token, expiresAt);
  }

  public Claims parse(String token) {
    return Jwts.parser()
        .verifyWith(key)
        .build()
        .parseSignedClaims(token)
        .getPayload();
  }

  public record IssuedToken(String token, Instant expiresAt) {}
}
