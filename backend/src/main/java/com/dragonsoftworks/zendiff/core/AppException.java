package com.dragonsoftworks.zendiff.core;

import lombok.Getter;

import org.springframework.http.HttpStatus;

/** Base of every module exception; core's advice turns it into a ProblemDetail with its code. */
@Getter
public abstract class AppException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final HttpStatus status;
    private final String code;

    protected AppException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
