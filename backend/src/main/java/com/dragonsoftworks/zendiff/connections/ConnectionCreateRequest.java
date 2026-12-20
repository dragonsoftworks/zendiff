package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.jspecify.annotations.Nullable;

/** Test and save a new connection; a blank name takes the default {@code {org} / {project}}. */
public record ConnectionCreateRequest(
        @NotNull ProviderKind providerKind,
        @NotBlank @Size(max = 2048) @Pattern(regexp = "(?i)https?://\\S+") String serverUrl,
        @NotBlank @Size(max = 256) String project,
        @NotBlank @Size(max = 1024) String token,
        @Nullable @Size(max = 100) String name) {

    @Override
    public String toString() {
        return "ConnectionCreateRequest[providerKind=%s, serverUrl=%s, project=%s, token=***, name=%s]"
                .formatted(providerKind, serverUrl, project, name);
    }
}
