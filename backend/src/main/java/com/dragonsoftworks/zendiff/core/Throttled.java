package com.dragonsoftworks.zendiff.core;

import lombok.Getter;

import org.springframework.http.HttpStatus;

import java.time.Duration;

/** Answers 503 with {@code Retry-After}: an external service said slow down (its 429). */
@Getter
public abstract class Throttled extends AppException {

    private static final long serialVersionUID = 1L;

    private final Duration retryAfter;

    protected Throttled(String code, String message, Duration retryAfter) {
        super(HttpStatus.SERVICE_UNAVAILABLE, code, message);
        this.retryAfter = retryAfter;
    }
}
