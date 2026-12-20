package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import java.util.UUID;

/** Active connection details for other modules; {@link #toString()} never reveals the secret. */
public record ActiveConnection(
        UUID connectionId, ProviderKind providerKind, ConnectionTarget target, String secret) {

    @Override
    public String toString() {
        return "ActiveConnection[connectionId="
                + connectionId
                + ", providerKind="
                + providerKind
                + ", target="
                + target
                + ", secret=***]";
    }
}
