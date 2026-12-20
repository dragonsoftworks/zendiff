package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.jspecify.annotations.Nullable;

/** Test and save changes; an empty token keeps the stored one. */
public record ConnectionUpdateRequest(
        @NotNull ProviderKind providerKind,
        @NotBlank @Size(max = 2048) @Pattern(regexp = "(?i)https?://\\S+") String serverUrl,
        @NotBlank @Size(max = 256) String project,
        @Nullable @Size(max = 1024) String token,
        @Nullable @Size(max = 100) String name,
        @NotNull Long version) {

    @Override
    public String toString() {
        return "ConnectionUpdateRequest[providerKind=%s, serverUrl=%s, project=%s, token=%s, name=%s, version=%s]"
                .formatted(
                        providerKind,
                        serverUrl,
                        project,
                        token == null ? null : "***",
                        name,
                        version);
    }
}
