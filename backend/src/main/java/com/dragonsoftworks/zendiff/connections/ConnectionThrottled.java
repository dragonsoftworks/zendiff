package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.Throttled;

import java.time.Duration;

/** The provider rate-limited the connection check (HTTP 429). */
public class ConnectionThrottled extends Throttled {

    private static final long serialVersionUID = 1L;

    public ConnectionThrottled(Duration retryAfter) {
        super("connections.throttled", "Rate limited by provider", retryAfter);
    }
}
