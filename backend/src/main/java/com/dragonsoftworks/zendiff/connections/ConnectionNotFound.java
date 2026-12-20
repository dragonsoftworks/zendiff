package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.NotFound;

/** No connection with this id. */
public class ConnectionNotFound extends NotFound {

    private static final long serialVersionUID = 1L;

    public ConnectionNotFound() {
        super("connections.not-found", "Connection not found");
    }
}
