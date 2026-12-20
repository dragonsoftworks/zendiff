package com.dragonsoftworks.zendiff.connections;

import java.util.UUID;

/** A saved connection; the token is never returned, only whether one is stored. */
public record ConnectionResponse(
        UUID id,
        String name,
        String providerKind,
        String serverUrl,
        String project,
        boolean active,
        boolean secretSet,
        long version) {}
