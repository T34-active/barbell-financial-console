package com.pbfc.console.auth;

import com.pbfc.console.common.ApiException;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

@Service
public class AuthService {

  public static final int MIN_PASSWORD_LENGTH = 8;
  /** BCrypt 只处理前 72 字节；中文等多字节字符必须按字节判断。 */
  public static final int MAX_PASSWORD_BYTES = 72;
  private static final Pattern USERNAME_PATTERN =
      Pattern.compile("^[\\p{L}\\p{N}._-]{2,64}$");

  private final AppUserRepository users;
  private final PasswordEncoder passwordEncoder;
  private final JwtService jwtService;
  private final String dummyPasswordHash;

  public AuthService(
      AppUserRepository users,
      PasswordEncoder passwordEncoder,
      JwtService jwtService) {
    this.users = users;
    this.passwordEncoder = passwordEncoder;
    this.jwtService = jwtService;
    this.dummyPasswordHash = passwordEncoder.encode("pbfc-dummy-password");
  }

  /**
   * 用户不存在时也跑一次 BCrypt，避免通过响应时间猜用户名。
   */
  public AppUser authenticate(String username, String password) {
    String normalized = username == null ? "" : username.trim();
    AppUser user = users.findByUsername(normalized).orElse(null);
    if (user == null) {
      safeMatches(password, dummyPasswordHash);
      throw badCredentials();
    }
    if (!safeMatches(password, user.getPasswordHash())) {
      throw badCredentials();
    }
    return user;
  }

  public AppUser require(AuthenticatedUser principal) {
    if (principal == null) {
      throw new ApiException(401, "unauthorized", "请先登录");
    }
    return users.findById(principal.id())
        .orElseThrow(() -> new ApiException(401, "unauthorized", "用户不存在"));
  }

  @Transactional
  public JwtService.IssuedToken changePassword(
      AuthenticatedUser principal,
      String currentPassword,
      String newPassword) {
    AppUser user = require(principal);
    if (!safeMatches(currentPassword, user.getPasswordHash())) {
      throw new ApiException(400, "bad_current_password", "当前密码不正确");
    }
    validatePassword(newPassword);
    if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
      throw new ApiException(400, "same_password", "新密码不能与当前密码相同");
    }
    user.setPasswordHash(passwordEncoder.encode(newPassword));
    // 旧 token 立即失效
    user.setTokenVersion(user.getTokenVersion() + 1);
    users.save(user);
    return jwtService.issue(user);
  }

  @Transactional
  public AppUser createBootstrapUser(String username, String password) {
    validatePassword(password);
    String normalized = username == null ? "" : username.trim();
    if (normalized.isEmpty() || normalized.length() > 64) {
      throw new IllegalStateException("APP_BOOTSTRAP_USERNAME 长度必须在 1-64 之间");
    }
    AppUser user = new AppUser();
    user.setUsername(normalized);
    user.setDisplayName(normalized);
    user.setPasswordHash(passwordEncoder.encode(password));
    user.setTokenVersion(0);
    return users.save(user);
  }

  /**
   * 邀请码校验在 Controller 完成；这里只负责账号格式、唯一性与落库。
   */
  @Transactional
  public AppUser register(String username, String password) {
    String normalized = normalizeUsername(username);
    validatePassword(password);
    if (users.findByUsername(normalized).isPresent()) {
      throw new ApiException(409, "username_taken", "该账号已存在");
    }
    AppUser user = new AppUser();
    user.setUsername(normalized);
    user.setDisplayName(normalized);
    user.setPasswordHash(passwordEncoder.encode(password));
    user.setTokenVersion(0);
    try {
      return users.save(user);
    } catch (DataIntegrityViolationException exception) {
      // 并发注册同一账号时会撞唯一索引（账号大小写不敏感的排序规则也会命中）。
      throw new ApiException(409, "username_taken", "该账号已存在");
    }
  }

  /**
   * 管理员重置密码：顺手递增 token_version，让该账号所有已签发的 token 立即失效。
   */
  @Transactional
  public void resetPassword(String username, String newPassword) {
    String normalized = username == null ? "" : username.trim();
    validatePassword(newPassword);
    AppUser user =
        users
            .findByUsername(normalized)
            .orElseThrow(() -> new ApiException(404, "user_not_found", "账号不存在"));
    user.setPasswordHash(passwordEncoder.encode(newPassword));
    user.setTokenVersion(user.getTokenVersion() + 1);
    users.save(user);
  }

  private static String normalizeUsername(String username) {
    String normalized = username == null ? "" : username.trim();
    if (!USERNAME_PATTERN.matcher(normalized).matches()) {
      throw new ApiException(
          400, "invalid_username", "账号需为 2-64 位字母、数字、中文、点、下划线或短横线");
    }
    return normalized;
  }

  private static void validatePassword(String password) {
    if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
      throw new ApiException(400, "weak_password", "密码至少 8 位");
    }
    if (password.isBlank()) {
      throw new ApiException(400, "weak_password", "密码不能全是空白字符");
    }
    if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
      throw new ApiException(
          400, "password_too_long", "密码的 UTF-8 编码不能超过 72 字节（约 24 个汉字）");
    }
  }

  /**
   * 超过 72 字节的输入不再交给 BCrypt，避免底层抛异常变成 500；按“密码错误”处理。
   */
  private boolean safeMatches(String rawPassword, String encodedPassword) {
    if (rawPassword == null || rawPassword.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
      passwordEncoder.matches("", dummyPasswordHash);
      return false;
    }
    return passwordEncoder.matches(rawPassword, encodedPassword);
  }

  private static ApiException badCredentials() {
    return new ApiException(401, "bad_credentials", "账号或密码错误");
  }
}
