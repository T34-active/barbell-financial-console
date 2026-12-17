package com.pbfc.console.auth;

import com.pbfc.console.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class BootstrapUserInitializer implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(BootstrapUserInitializer.class);

  private final AppUserRepository users;
  private final AuthService authService;
  private final AppProperties properties;

  public BootstrapUserInitializer(
      AppUserRepository users,
      AuthService authService,
      AppProperties properties) {
    this.users = users;
    this.authService = authService;
    this.properties = properties;
  }

  @Override
  public void run(ApplicationArguments args) {
    if (users.count() > 0) {
      return;
    }

    AppProperties.Bootstrap bootstrap = properties.bootstrap();
    String username = trimToNull(bootstrap == null ? null : bootstrap.username());
    // 密码不能 trim：首尾空格也是用户输入的一部分。
    String password = bootstrap == null ? null : bootstrap.password();
    if (username == null || password == null || password.isBlank()) {
      log.warn("数据库里还没有账号。设置 APP_BOOTSTRAP_USERNAME / APP_BOOTSTRAP_PASSWORD 后重启即可创建初始账号。");
      return;
    }
    if (password.length() < AuthService.MIN_PASSWORD_LENGTH) {
      throw new IllegalStateException("APP_BOOTSTRAP_PASSWORD 至少 8 位");
    }

    authService.createBootstrapUser(username, password);
    log.info("已创建初始账号: {}", username);
  }

  private static String trimToNull(String value) {
    if (value == null) {
      return null;
    }
    String trimmed = value.trim();
    return trimmed.isEmpty() ? null : trimmed;
  }
}
