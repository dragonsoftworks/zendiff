package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.Invalid;

import org.jspecify.annotations.Nullable;

/** A connection request that cannot be saved; {@code field} names the form field it concerns. */
public class ConnectionInvalid extends Invalid {

    private static final long serialVersionUID = 1L;

    /** Creates a rejection of a bad request, naming the offending field when there is one. */
    public ConnectionInvalid(String code, String message, @Nullable String field) {
        super(code, message, field);
    }
}
