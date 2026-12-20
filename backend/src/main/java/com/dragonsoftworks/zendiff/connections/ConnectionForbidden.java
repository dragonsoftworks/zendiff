package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.Forbidden;

/** Provider rejected the token or its scopes during a connection check. */
public class ConnectionForbidden extends Forbidden {

    private static final long serialVersionUID = 1L;

    public ConnectionForbidden(String code, String message) {
        super(code, message);
    }
}
