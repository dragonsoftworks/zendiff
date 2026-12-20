package com.dragonsoftworks.zendiff.connections;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import org.jspecify.annotations.Nullable;

/** Test and save changes; an empty token keeps the stored one. */
public record ConnectionUpdateRequest(
        @NotBlank String providerKind,
        @NotBlank @Pattern(regexp = "(?i)https?://\\S+") String serverUrl,
        @NotBlank String project,
        @Nullable String token,
        @Nullable String name,
        long version) {}
