package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.SecretStoreException;
import com.dragonsoftworks.zendiff.core.Unavailable;

/** The provider or system keychain could not be reached. */
public class ConnectionUnavailable extends Unavailable {

    private static final long serialVersionUID = 1L;

    /** Creates a failure for a provider or keychain that cannot be reached. */
    public ConnectionUnavailable(String code, String message) {
        super(code, message);
    }

    /** Creates an unavailable failure that keeps its cause. */
    public ConnectionUnavailable(String code, String message, Throwable cause) {
        super(code, message, cause);
    }

    /** The failure for a keychain that could not be read or written. */
    public static ConnectionUnavailable keychain(SecretStoreException cause) {
        return new ConnectionUnavailable(
                "connections.keychain-unavailable", "The system keychain is unavailable", cause);
    }
}
