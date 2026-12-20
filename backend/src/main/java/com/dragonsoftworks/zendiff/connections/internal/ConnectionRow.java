package com.dragonsoftworks.zendiff.connections.internal;

import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import java.util.UUID;

/** A stored connection as the connection service sees it; the entity never leaves the module. */
public record ConnectionRow(
        UUID id,
        String name,
        ProviderKind providerKind,
        String serverUrl,
        String project,
        boolean active,
        Long version) {}
