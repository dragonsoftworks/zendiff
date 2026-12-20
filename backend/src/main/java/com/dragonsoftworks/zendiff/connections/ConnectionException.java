package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.AppException;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;

/** A connection request that cannot be saved; {@code field} names the form field it concerns. */
public class ConnectionException extends AppException {

    private static final long serialVersionUID = 1L;

    public ConnectionException(
            HttpStatus status, String code, String message, @Nullable String field) {
        super(status, code, message, field);
    }

    public static ConnectionException invalid(String code, String message, @Nullable String field) {
        return new ConnectionException(HttpStatus.UNPROCESSABLE_CONTENT, code, message, field);
    }

    public static ConnectionException keychain(IllegalStateException cause) {
        var e =
                new ConnectionException(
                        HttpStatus.BAD_GATEWAY,
                        "connections.keychain-unavailable",
                        "The system keychain is unavailable",
                        null);
        e.initCause(cause);
        return e;
    }
}
