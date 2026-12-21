package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.Invalid;

import org.jspecify.annotations.Nullable;

/** The request is well formed but the provider or the pull request cannot honour it (422). */
public class ReviewInvalid extends Invalid {

    private static final long serialVersionUID = 1L;

    /** Creates a rejection of a bad request, naming the offending field when there is one. */
    public ReviewInvalid(String code, String message, @Nullable String field) {
        super(code, message, field);
    }
}
