package com.dragonsoftworks.zendiff.core;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;

/** Answers 422; subclasses pass their code, for example {@code <module>.<kebab-case>}. */
public abstract class Invalid extends AppException {

    private static final long serialVersionUID = 1L;

    protected Invalid(String code, String message) {
        super(HttpStatus.UNPROCESSABLE_CONTENT, code, message);
    }

    protected Invalid(String code, String message, @Nullable String field) {
        super(HttpStatus.UNPROCESSABLE_CONTENT, code, message, field);
    }
}
