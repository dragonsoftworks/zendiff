package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import java.util.UUID;

/** A saved connection; the token is never returned, only whether one is stored. */
public record ConnectionResponse(
        UUID id,
        String name,
        ProviderKind providerKind,
        String serverUrl,
        String project,
        boolean active,
        boolean secretSet,
        long version) {}
