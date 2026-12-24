package com.dragonsoftworks.zendiff.core;

import jakarta.servlet.http.HttpServletRequest;

/** The one place that turns the peer address into a throttle key (docs/spring/rules.md rule 27). */
public final class ClientAddress {

    private ClientAddress() {}

    /** Returns the peer address of the request: the client's throttle key. */
    public static String of(HttpServletRequest request) {
        return request.getRemoteAddr();
    }
}
