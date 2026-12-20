package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.Forbidden;

import java.util.List;
import java.util.Map;

/**
 * Provider rejected the token or its scopes, or the keychain secret is missing. A missing scope
 * names the scopes the token needs and the page where the user creates a new one.
 */
public class ReviewForbidden extends Forbidden {

    private static final long serialVersionUID = 1L;

    public ReviewForbidden(String code, String message) {
        super(code, message);
    }

    public ReviewForbidden(
            String code, String message, List<String> requiredScopes, String tokenPageUrl) {
        super(
                code,
                message,
                Map.of(REQUIRED_SCOPES, List.copyOf(requiredScopes), TOKEN_PAGE_URL, tokenPageUrl));
    }
}
