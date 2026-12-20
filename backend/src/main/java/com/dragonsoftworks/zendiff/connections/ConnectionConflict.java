package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.Conflict;

/** The connection changed since the caller loaded it. */
public class ConnectionConflict extends Conflict {

    private static final long serialVersionUID = 1L;

    public ConnectionConflict() {
        super("edit.conflict", "Changed by someone else");
    }
}
