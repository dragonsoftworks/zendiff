package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.Forbidden;

/** Provider rejected the token or its scopes, or the keychain secret is missing. */
public class ReviewForbidden extends Forbidden {

    private static final long serialVersionUID = 1L;

    public ReviewForbidden(String code, String message) {
        super(code, message);
    }
}
