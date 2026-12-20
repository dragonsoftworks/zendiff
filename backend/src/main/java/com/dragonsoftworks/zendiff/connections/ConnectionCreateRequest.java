package com.dragonsoftworks.zendiff.connections;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import org.jspecify.annotations.Nullable;

/** Test and save a new connection; a blank name takes the default {@code {org} / {project}}. */
public record ConnectionCreateRequest(
        @NotBlank String providerKind,
        @NotBlank @Pattern(regexp = "(?i)https?://\\S+") String serverUrl,
        @NotBlank String project,
        @NotBlank String token,
        @Nullable String name) {}
