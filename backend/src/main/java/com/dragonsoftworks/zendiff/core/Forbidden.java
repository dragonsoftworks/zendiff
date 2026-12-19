package com.dragonsoftworks.zendiff.core;

import org.springframework.http.HttpStatus;

/** Answers 403; subclasses pass their code, for example {@code <module>.<kebab-case>}. */
public abstract class Forbidden extends AppException {

    private static final long serialVersionUID = 1L;

    protected Forbidden(String code, String message) {
        super(HttpStatus.FORBIDDEN, code, message);
    }
}
