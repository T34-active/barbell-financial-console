package com.pbfc.console.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;

public record LoginResponse(
    String token,
    @JsonProperty("token_type") String tokenType,
    @JsonProperty("expires_at") Instant expiresAt,
    UserView user) {}
