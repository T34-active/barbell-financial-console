package com.pbfc.console.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
    @NotBlank(message = "请输入当前密码")
    @JsonProperty("current_password")
    String currentPassword,

    @NotBlank(message = "请输入新密码")
    @Size(min = 8, max = 72, message = "新密码长度必须在 8-72 位之间")
    @JsonProperty("new_password")
    String newPassword) {}
