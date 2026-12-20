package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.NotFound;

/** No connection with this id, or the provider reported 404 for the project. */
public class ConnectionNotFound extends NotFound {

    private static final long serialVersionUID = 1L;

    public ConnectionNotFound() {
        this("Connection not found");
    }

    public ConnectionNotFound(String message) {
        super("connections.not-found", message);
    }
}
