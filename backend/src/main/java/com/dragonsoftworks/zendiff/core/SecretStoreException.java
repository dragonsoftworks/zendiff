package com.dragonsoftworks.zendiff.core;

/** The OS keychain could not be read or written; the only failure a {@link SecretStore} raises. */
public class SecretStoreException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    /** Creates a keychain failure that keeps its cause. */
    public SecretStoreException(String message, Throwable cause) {
        super(message, cause);
    }

    /** Creates a keychain failure. */
    public SecretStoreException(String message) {
        super(message);
    }
}
