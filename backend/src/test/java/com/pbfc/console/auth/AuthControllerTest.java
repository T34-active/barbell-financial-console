package com.pbfc.console.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pbfc.console.config.AppProperties;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = AuthController.class)
@AutoConfigureMockMvc(addFilters = false)
class AuthControllerTest {

  private static final String VALID_PASSWORD = "足够长的测试密码";

  @Autowired private MockMvc mvc;

  @MockBean private AuthService authService;
  @MockBean private JwtService jwtService;
  @MockBean private LoginRateLimiter rateLimiter;
  @MockBean private AppProperties properties;

  @BeforeEach
  void setUp() {
    when(properties.register()).thenReturn(new AppProperties.Register("invite-123"));
    when(properties.admin()).thenReturn(new AppProperties.Admin("admin-token-abc"));
  }

  @Test
  void registerReturnsTokenForValidInviteCode() throws Exception {
    AppUser user = new AppUser();
    user.setUsername("zhangsan");
    user.setDisplayName("zhangsan");
    when(authService.register("zhangsan", VALID_PASSWORD)).thenReturn(user);
    when(jwtService.issue(user))
        .thenReturn(new JwtService.IssuedToken("token-abc", Instant.parse("2026-12-24T00:00:00Z")));

    mvc.perform(
            post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"username\":\"zhangsan\",\"password\":\""
                        + VALID_PASSWORD
                        + "\",\"invite_code\":\"invite-123\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.token").value("token-abc"))
        .andExpect(jsonPath("$.user.username").value("zhangsan"));
  }

  @Test
  void registerRejectsWrongInviteCode() throws Exception {
    mvc.perform(
            post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"username\":\"zhangsan\",\"password\":\""
                        + VALID_PASSWORD
                        + "\",\"invite_code\":\"wrong\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error").value("invalid_invite_code"));

    verify(authService, never()).register(anyString(), anyString());
  }

  @Test
  void registerIsDisabledWhenInviteCodeMissing() throws Exception {
    when(properties.register()).thenReturn(new AppProperties.Register("  "));

    mvc.perform(
            post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"username\":\"zhangsan\",\"password\":\""
                        + VALID_PASSWORD
                        + "\",\"invite_code\":\"whatever\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error").value("registration_disabled"));
  }

  @Test
  void registerRejectsShortPasswordBeforeServiceCall() throws Exception {
    mvc.perform(
            post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"username\":\"zhangsan\",\"password\":\"1234567\",\"invite_code\":\"invite-123\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("validation_failed"));

    verify(authService, never()).register(anyString(), anyString());
  }

  @Test
  void adminResetRequiresMatchingToken() throws Exception {
    mvc.perform(
            post("/api/auth/admin/reset-password")
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Admin-Token", "wrong-token")
                .content("{\"username\":\"zhangsan\",\"new_password\":\"新的临时密码很长\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error").value("invalid_admin_token"));

    verify(authService, never()).resetPassword(anyString(), anyString());
  }

  @Test
  void adminResetUpdatesPasswordWithToken() throws Exception {
    mvc.perform(
            post("/api/auth/admin/reset-password")
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Admin-Token", "admin-token-abc")
                .content("{\"username\":\"zhangsan\",\"new_password\":\"新的临时密码很长\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.ok").value(true));

    verify(authService).resetPassword("zhangsan", "新的临时密码很长");
  }
}
