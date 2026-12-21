package com.dragonsoftworks.zendiff.core;

import java.time.Duration;

/** Too many client error reports from one client: 503 with {@code Retry-After}. */
public class ClientErrorThrottled extends Throttled {

    private static final long serialVersionUID = 1L;

    ClientErrorThrottled(Duration retryAfter) {
        super("client.throttled", "Too many client error reports", retryAfter);
    }
}
