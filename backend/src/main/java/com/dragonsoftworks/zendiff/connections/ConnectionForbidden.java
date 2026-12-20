package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.Forbidden;

import java.util.List;
import java.util.Map;

/**
 * Provider rejected the token or its scopes during a connection check. A missing scope names the
 * scopes the token needs and the page where the user creates a new one.
 */
public class ConnectionForbidden extends Forbidden {

    private static final long serialVersionUID = 1L;

    public ConnectionForbidden(String code, String message) {
        super(code, message);
    }

    public ConnectionForbidden(
            String code, String message, List<String> requiredScopes, String tokenPageUrl) {
        super(
                code,
                message,
                Map.of(REQUIRED_SCOPES, List.copyOf(requiredScopes), TOKEN_PAGE_URL, tokenPageUrl));
    }
}
