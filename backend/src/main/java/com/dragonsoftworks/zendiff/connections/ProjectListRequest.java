package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.jspecify.annotations.Nullable;

import java.util.UUID;

/**
 * Lists the projects a token can see. A blank token with a {@code connectionId} uses that
 * connection's stored token, only while the server and provider are unchanged.
 */
public record ProjectListRequest(
        @NotNull ProviderKind providerKind,
        @NotBlank @Size(max = 2048) @Pattern(regexp = "(?i)https://\\S+") String serverUrl,
        @Nullable @Size(max = 1024) String token,
        @Nullable UUID connectionId) {

    @Override
    public String toString() {
        return "ProjectListRequest[providerKind=%s, serverUrl=%s, token=%s, connectionId=%s]"
                .formatted(providerKind, serverUrl, token == null ? null : "***", connectionId);
    }
}
