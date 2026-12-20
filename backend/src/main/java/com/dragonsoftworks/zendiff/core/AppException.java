package com.dragonsoftworks.zendiff.core;

import lombok.Getter;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;

import java.util.Map;

/** Base of every module exception; core's advice turns it into a ProblemDetail with its code. */
@Getter
public abstract class AppException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final HttpStatus status;
    private final String code;

    /** The request field the error concerns; null when it concerns no single field. */
    @Nullable private final String field;

    /** Extra ProblemDetail members (for example the scopes a token lacks); empty by default. */
    private final Map<String, Object> properties;

    protected AppException(HttpStatus status, String code, String message) {
        this(status, code, message, null);
    }

    protected AppException(HttpStatus status, String code, String message, @Nullable String field) {
        this(status, code, message, field, null);
    }

    protected AppException(
            HttpStatus status,
            String code,
            String message,
            @Nullable String field,
            @Nullable Throwable cause) {
        this(status, code, message, field, cause, Map.of());
    }

    protected AppException(
            HttpStatus status,
            String code,
            String message,
            @Nullable String field,
            @Nullable Throwable cause,
            Map<String, Object> properties) {
        super(message, cause);
        this.status = status;
        this.code = code;
        this.field = field;
        this.properties = Map.copyOf(properties);
    }
}
