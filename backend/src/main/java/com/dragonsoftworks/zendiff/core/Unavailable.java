package com.dragonsoftworks.zendiff.core;

import org.springframework.http.HttpStatus;

/** Answers 502: an external service failed; subclasses pass {@code <module>.unavailable}. */
public abstract class Unavailable extends AppException {

    private static final long serialVersionUID = 1L;

    protected Unavailable(String code, String message) {
        super(HttpStatus.BAD_GATEWAY, code, message);
    }

    protected Unavailable(String code, String message, Throwable cause) {
        super(HttpStatus.BAD_GATEWAY, code, message, null, cause);
    }
}
