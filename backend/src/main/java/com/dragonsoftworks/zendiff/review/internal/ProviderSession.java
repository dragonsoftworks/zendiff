package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import java.util.UUID;

/** The active connection with the provider that serves it; {@code toString} hides the secret. */
public record ProviderSession(ActiveConnection active, PullRequestProvider provider) {

    public UUID connectionId() {
        return active.connectionId();
    }

    public ConnectionTarget target() {
        return active.target();
    }

    public String secret() {
        return active.secret();
    }
}
