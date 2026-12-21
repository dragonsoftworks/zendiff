package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.NotFound;

/** No connection with this id, or the provider reported 404 for the project. */
public class ConnectionNotFound extends NotFound {

    private static final long serialVersionUID = 1L;

    /** Creates a not-found failure with the default message. */
    public ConnectionNotFound() {
        this("Connection not found");
    }

    /** Creates a not-found failure with a user-facing message. */
    public ConnectionNotFound(String message) {
        super("connections.not-found", message);
    }
}
