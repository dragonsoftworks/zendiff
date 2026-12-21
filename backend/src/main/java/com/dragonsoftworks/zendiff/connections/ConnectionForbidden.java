package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.Forbidden;

import org.jspecify.annotations.Nullable;

import java.util.List;

/**
 * Provider rejected the token or its scopes during a connection check. A missing scope names the
 * scopes the token needs and the page where the user creates a new one.
 */
public class ConnectionForbidden extends Forbidden {

    private static final long serialVersionUID = 1L;

    /** Creates a refusal with a stable error code and a user-facing message. */
    public ConnectionForbidden(String code, String message) {
        super(code, message);
    }

    /** Creates a refusal that also names the token problem so the client can link to it. */
    public ConnectionForbidden(
            String code,
            String message,
            List<String> requiredScopes,
            @Nullable String tokenPageUrl) {
        super(code, message, requiredScopes, tokenPageUrl);
    }
}
