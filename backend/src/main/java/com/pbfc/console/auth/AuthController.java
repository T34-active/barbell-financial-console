package com.pbfc.console.auth;

import com.pbfc.console.auth.dto.ChangePasswordRequest;
import com.pbfc.console.auth.dto.ChangePasswordResponse;
import com.pbfc.console.auth.dto.LoginRequest;
import com.pbfc.console.auth.dto.LoginResponse;
import com.pbfc.console.auth.dto.AdminResetRequest;
import com.pbfc.console.auth.dto.RegisterRequest;
import com.pbfc.console.auth.dto.UserView;
import com.pbfc.console.common.ApiException;
import com.pbfc.console.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

  private final AuthService authService;
  private final JwtService jwtService;
  private final LoginRateLimiter rateLimiter;
  private final AppProperties properties;

  /** 注册/重置按 IP 的窗口预算：10 次 / 10 分钟，防脚本刷接口。 */
  private static final int AUTH_ACTION_MAX = 10;
  private static final Duration AUTH_ACTION_WINDOW = Duration.ofMinutes(10);

  public AuthController(
      AuthService authService,
      JwtService jwtService,
      LoginRateLimiter rateLimiter,
      AppProperties properties) {
    this.authService = authService;
    this.jwtService = jwtService;
    this.rateLimiter = rateLimiter;
    this.properties = properties;
  }

  @PostMapping("/login")
  public LoginResponse login(
      @Valid @RequestBody LoginRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    String key = ClientIp.resolve(request) + "|" + body.username().trim().toLowerCase(Locale.ROOT);
    if (rateLimiter.isBlocked(key)) {
      response.setHeader("Retry-After", Long.toString(rateLimiter.retryAfterSeconds(key)));
      throw new ApiException(429, "too_many_attempts", "尝试次数过多，请稍后再试");
    }

    try {
      AppUser user = authService.authenticate(body.username(), body.password());
      rateLimiter.reset(key);
      JwtService.IssuedToken token = jwtService.issue(user);
      return new LoginResponse(
          token.token(),
          "Bearer",
          token.expiresAt(),
          new UserView(user.getUsername(), user.getDisplayName()));
    } catch (ApiException exception) {
      if ("bad_credentials".equals(exception.getCode())) {
        rateLimiter.recordFailure(key);
      }
      throw exception;
    }
  }

  @GetMapping("/me")
  public UserView me(@AuthenticationPrincipal AuthenticatedUser principal) {
    AppUser user = authService.require(principal);
    return new UserView(user.getUsername(), user.getDisplayName());
  }

  @PostMapping("/register")
  public LoginResponse register(
      @Valid @RequestBody RegisterRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    AppProperties.Register register = properties.register();
    String inviteCode = register == null ? null : register.inviteCode();
    if (inviteCode == null || inviteCode.isBlank()) {
      throw new ApiException(403, "registration_disabled", "注册未开启，请联系管理员开通账号");
    }

    String windowKey = "register|" + ClientIp.resolve(request);
    if (!AttemptBudget.tryAcquire(windowKey, AUTH_ACTION_MAX, AUTH_ACTION_WINDOW)) {
      response.setHeader("Retry-After", Long.toString(AUTH_ACTION_WINDOW.toSeconds()));
      throw new ApiException(429, "too_many_attempts", "尝试次数过多，请稍后再试");
    }
    if (!constantTimeEquals(inviteCode, body.inviteCode())) {
      throw new ApiException(403, "invalid_invite_code", "邀请码不正确");
    }

    AppUser user = authService.register(body.username(), body.password());
    JwtService.IssuedToken token = jwtService.issue(user);
    return new LoginResponse(
        token.token(),
        "Bearer",
        token.expiresAt(),
        new UserView(user.getUsername(), user.getDisplayName()));
  }

  /**
   * 管理员重置密码，不依赖邮件服务；需在请求头带 X-Admin-Token。
   */
  @PostMapping("/admin/reset-password")
  public Map<String, Object> adminResetPassword(
      @Valid @RequestBody AdminResetRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    AppProperties.Admin admin = properties.admin();
    String adminToken = admin == null ? null : admin.token();
    if (adminToken == null || adminToken.isBlank()) {
      throw new ApiException(403, "admin_disabled", "管理接口未开启");
    }

    String windowKey = "admin-reset|" + ClientIp.resolve(request);
    if (!AttemptBudget.tryAcquire(windowKey, AUTH_ACTION_MAX, AUTH_ACTION_WINDOW)) {
      response.setHeader("Retry-After", Long.toString(AUTH_ACTION_WINDOW.toSeconds()));
      throw new ApiException(429, "too_many_attempts", "尝试次数过多，请稍后再试");
    }
    if (!constantTimeEquals(adminToken, request.getHeader("X-Admin-Token"))) {
      throw new ApiException(403, "invalid_admin_token", "管理令牌不正确");
    }

    authService.resetPassword(body.username(), body.newPassword());
    return Map.of("ok", true);
  }

  @PutMapping("/password")
  public ChangePasswordResponse changePassword(
      @AuthenticationPrincipal AuthenticatedUser principal,
      @Valid @RequestBody ChangePasswordRequest body) {
    JwtService.IssuedToken token =
        authService.changePassword(principal, body.currentPassword(), body.newPassword());
    return new ChangePasswordResponse(token.token(), "Bearer", token.expiresAt());
  }

  private static boolean constantTimeEquals(String expected, String provided) {
    if (expected == null || expected.isBlank() || provided == null) {
      return false;
    }
    return MessageDigest.isEqual(
        expected.trim().getBytes(StandardCharsets.UTF_8),
        provided.trim().getBytes(StandardCharsets.UTF_8));
  }
}
