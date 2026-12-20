package com.dragonsoftworks.zendiff.core;

/** The OS keychain could not be read or written; the only failure a {@link SecretStore} raises. */
public class SecretStoreException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public SecretStoreException(String message, Throwable cause) {
        super(message, cause);
    }

    public SecretStoreException(String message) {
        super(message);
    }
}
