package com.pbfc.console.auth;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class JwtAuthFilter extends OncePerRequestFilter {

  private final JwtService jwtService;
  private final AppUserRepository users;

  public JwtAuthFilter(JwtService jwtService, AppUserRepository users) {
    this.jwtService = jwtService;
    this.users = users;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request,
      HttpServletResponse response,
      FilterChain filterChain) throws ServletException, IOException {
    String header = request.getHeader(HttpHeaders.AUTHORIZATION);
    if (header != null && header.startsWith("Bearer ")) {
      String token = header.substring("Bearer ".length()).trim();
      if (!token.isEmpty()) {
        authenticate(token);
      }
    }
    filterChain.doFilter(request, response);
  }

  private void authenticate(String token) {
    try {
      Claims claims = jwtService.parse(token);
      Object rawUid = claims.get("uid");
      if (!(rawUid instanceof Number uid)) {
        return;
      }
      Object rawVersion = claims.get("ver");
      int tokenVersion = rawVersion instanceof Number version ? version.intValue() : -1;
      users.findById(uid.longValue())
          .filter(user -> user.getUsername().equals(claims.getSubject()))
          .filter(user -> user.getTokenVersion() == tokenVersion)
          .ifPresent(user -> {
            AuthenticatedUser principal = new AuthenticatedUser(user.getId(), user.getUsername());
            UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(
                    principal,
                    null,
                    List.of(new SimpleGrantedAuthority("ROLE_USER")));
            SecurityContextHolder.getContext().setAuthentication(authentication);
          });
    } catch (JwtException | IllegalArgumentException ignored) {
      SecurityContextHolder.clearContext();
    }
  }
}
