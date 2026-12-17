package com.pbfc.console.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
    @NotBlank(message = "请输入账号")
    @Size(max = 64, message = "账号不能超过 64 位")
    String username,

    @NotBlank(message = "请输入密码")
    @Size(max = 72, message = "密码不能超过 72 位")
    String password) {}
