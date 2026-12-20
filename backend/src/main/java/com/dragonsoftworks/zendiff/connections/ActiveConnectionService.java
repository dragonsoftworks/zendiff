package com.dragonsoftworks.zendiff.connections;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.UUID;

/** Read-only view of the active connection, the only part of this module other modules use. */
@Service
@RequiredArgsConstructor
public class ActiveConnectionService {

    private final ConnectionService connections;

    /** The active connection with its stored secret, empty when no connection is active. */
    public Optional<ActiveConnection> active() {
        return connections.active();
    }

    /** The active connection's id; never touches the keychain, so local state works without it. */
    public Optional<UUID> activeId() {
        return connections.activeId();
    }
}
