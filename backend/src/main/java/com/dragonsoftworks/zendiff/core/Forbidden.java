package com.dragonsoftworks.zendiff.core;

import org.springframework.http.HttpStatus;

import java.util.Map;

/** Answers 403; subclasses pass their code, for example {@code <module>.<kebab-case>}. */
public abstract class Forbidden extends AppException {

    /** ProblemDetail member: display names of the scopes the credential needs. */
    public static final String REQUIRED_SCOPES = "requiredScopes";

    /** ProblemDetail member: the provider page where the user creates a new credential. */
    public static final String TOKEN_PAGE_URL = "tokenPageUrl";

    private static final long serialVersionUID = 1L;

    protected Forbidden(String code, String message) {
        super(HttpStatus.FORBIDDEN, code, message);
    }

    /** {@code properties} become extra ProblemDetail members, such as {@link #REQUIRED_SCOPES}. */
    protected Forbidden(String code, String message, Map<String, Object> properties) {
        super(HttpStatus.FORBIDDEN, code, message, null, null, properties);
    }
}
