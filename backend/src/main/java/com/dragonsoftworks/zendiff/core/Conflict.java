package com.dragonsoftworks.zendiff.core;

import org.springframework.http.HttpStatus;

/** Answers 409; subclasses pass their code, for example {@code <module>.<kebab-case>}. */
public abstract class Conflict extends AppException {

    private static final long serialVersionUID = 1L;

    protected Conflict(String code, String message) {
        super(HttpStatus.CONFLICT, code, message);
    }
}
