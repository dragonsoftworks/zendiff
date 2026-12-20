package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionService;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.Optional;

/** Read-only view of the active connection, the only part of this module other modules use. */
@Service
@RequiredArgsConstructor
public class ActiveConnections {

    private final ConnectionService connections;

    /** The active connection with its stored secret, empty when no connection is active. */
    public Optional<ActiveConnection> active() {
        return connections.active();
    }
}
