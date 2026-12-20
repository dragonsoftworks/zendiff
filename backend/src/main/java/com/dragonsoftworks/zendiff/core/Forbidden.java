package com.dragonsoftworks.zendiff.core;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;

import java.util.LinkedHashMap;
import java.util.List;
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

    /**
     * A missing scope: {@link #REQUIRED_SCOPES}, and {@link #TOKEN_PAGE_URL} unless it is null or
     * blank.
     */
    protected Forbidden(
            String code,
            String message,
            List<String> requiredScopes,
            @Nullable String tokenPageUrl) {
        this(code, message, scopeProperties(requiredScopes, tokenPageUrl));
    }

    private static Map<String, Object> scopeProperties(
            List<String> requiredScopes, @Nullable String tokenPageUrl) {
        Map<String, Object> properties = new LinkedHashMap<>();
        properties.put(REQUIRED_SCOPES, List.copyOf(requiredScopes));
        if (tokenPageUrl != null && !tokenPageUrl.isBlank()) {
            properties.put(TOKEN_PAGE_URL, tokenPageUrl);
        }
        return properties;
    }
}
