package com.dragonsoftworks.zendiff.shared.provider;

import java.net.URI;

/** The one place a user-entered server URL becomes a {@link URI}; it is read, never called. */
final class ConnectionUriGuard {

    private ConnectionUriGuard() {}

    /**
     * The parsed URL.
     *
     * @throws IllegalArgumentException when it is no URI or has a scheme other than http or https
     */
    static URI parse(String serverUrl) {
        URI uri = URI.create(serverUrl);
        String scheme = uri.getScheme();
        if (scheme != null
                && !"https".equalsIgnoreCase(scheme)
                && !"http".equalsIgnoreCase(scheme)) {
            throw new IllegalArgumentException("A server URL is http or https");
        }
        return uri;
    }
}
