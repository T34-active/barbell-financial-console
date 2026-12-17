package com.pbfc.console.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record UserView(
    String username,
    @JsonProperty("display_name") String displayName) {}
