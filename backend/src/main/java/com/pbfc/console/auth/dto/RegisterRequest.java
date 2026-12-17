package com.pbfc.console.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
    @NotBlank(message = "请输入账号")
    @Size(min = 2, max = 64, message = "账号长度必须在 2-64 位之间")
    String username,

    @NotBlank(message = "请输入密码")
    @Size(min = 8, max = 72, message = "密码长度必须在 8-72 位之间")
    String password,

    @NotBlank(message = "请输入邀请码")
    @JsonProperty("invite_code")
    String inviteCode) {}
