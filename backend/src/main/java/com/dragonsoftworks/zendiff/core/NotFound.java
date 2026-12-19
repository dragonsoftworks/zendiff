package com.dragonsoftworks.zendiff.core;

import org.springframework.http.HttpStatus;

/** Answers 404; subclasses pass their code, for example {@code <module>.<kebab-case>}. */
public abstract class NotFound extends AppException {

    private static final long serialVersionUID = 1L;

    protected NotFound(String code, String message) {
        super(HttpStatus.NOT_FOUND, code, message);
    }
}
