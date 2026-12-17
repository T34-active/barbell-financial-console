package com.pbfc.console.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pbfc.console.common.ApiException;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthServiceTest {

  private AppUserRepository users;
  private PasswordEncoder encoder;
  private AuthService service;

  @BeforeEach
  void setUp() {
    users = mock(AppUserRepository.class);
    encoder = new BCryptPasswordEncoder(4);
    service = new AuthService(users, encoder, mock(JwtService.class));
  }

  @Test
  void registerCreatesAccountWithBcryptHashAndVersionZero() {
    when(users.findByUsername("zhangsan")).thenReturn(Optional.empty());
    when(users.save(any(AppUser.class))).thenAnswer(invocation -> invocation.getArgument(0));

    AppUser user = service.register("  zhangsan  ", "足够长的测试密码");

    assertThat(user.getUsername()).isEqualTo("zhangsan");
    assertThat(user.getDisplayName()).isEqualTo("zhangsan");
    assertThat(user.getTokenVersion()).isZero();
    assertThat(encoder.matches("足够长的测试密码", user.getPasswordHash())).isTrue();
  }

  @Test
  void registerRejectsDuplicateUsername() {
    when(users.findByUsername("admin")).thenReturn(Optional.of(new AppUser()));

    assertThatThrownBy(() -> service.register("admin", "足够长的测试密码"))
        .isInstanceOfSatisfying(
            ApiException.class,
            exception -> {
              assertThat(exception.getStatus()).isEqualTo(409);
              assertThat(exception.getCode()).isEqualTo("username_taken");
            });
  }

  @Test
  void registerMapsUniqueIndexRaceTo409() {
    when(users.findByUsername("zhangsan")).thenReturn(Optional.empty());
    when(users.save(any(AppUser.class)))
        .thenThrow(new DataIntegrityViolationException("duplicate entry"));

    assertThatThrownBy(() -> service.register("zhangsan", "足够长的测试密码"))
        .isInstanceOfSatisfying(
            ApiException.class,
            exception -> assertThat(exception.getCode()).isEqualTo("username_taken"));
  }

  @Test
  void registerRejectsBlankSpacesAndShortPasswords() {
    assertThatThrownBy(() -> service.register("a b", "足够长的测试密码"))
        .isInstanceOfSatisfying(
            ApiException.class,
            exception -> assertThat(exception.getCode()).isEqualTo("invalid_username"));
    assertThatThrownBy(() -> service.register("zhangsan", "1234567"))
        .isInstanceOfSatisfying(
            ApiException.class,
            exception -> assertThat(exception.getCode()).isEqualTo("weak_password"));
  }

  @Test
  void resetPasswordUpdatesHashAndInvalidatesOldTokens() {
    AppUser user = new AppUser();
    user.setUsername("zhangsan");
    user.setPasswordHash(encoder.encode("旧密码老长了"));
    user.setTokenVersion(3);
    when(users.findByUsername("zhangsan")).thenReturn(Optional.of(user));
    when(users.save(any(AppUser.class))).thenAnswer(invocation -> invocation.getArgument(0));

    service.resetPassword(" zhangsan ", "新的临时密码很长");

    assertThat(user.getTokenVersion()).isEqualTo(4);
    assertThat(encoder.matches("新的临时密码很长", user.getPasswordHash())).isTrue();
  }

  @Test
  void resetPasswordRejectsUnknownUser() {
    when(users.findByUsername("nobody")).thenReturn(Optional.empty());

    assertThatThrownBy(() -> service.resetPassword("nobody", "新的临时密码很长"))
        .isInstanceOfSatisfying(
            ApiException.class,
            exception -> {
              assertThat(exception.getStatus()).isEqualTo(404);
              assertThat(exception.getCode()).isEqualTo("user_not_found");
            });
  }
}
