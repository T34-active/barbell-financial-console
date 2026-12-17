package com.pbfc.console.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
    Jwt jwt,
    Bootstrap bootstrap,
    List<String> corsAllowedOrigins,
    Login login,
    Register register,
    Admin admin) {

  public record Jwt(String secret, Duration ttl) {}

  public record Bootstrap(String username, String password) {}

  public record Login(int maxAttempts, Duration window) {}

  /** 邀请码注册：留空表示关闭注册入口。 */
  public record Register(String inviteCode) {}

  /** 管理员重置密码令牌：留空表示关闭该接口。 */
  public record Admin(String token) {}
}
