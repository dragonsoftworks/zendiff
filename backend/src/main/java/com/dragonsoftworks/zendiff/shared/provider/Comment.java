package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

import java.time.Instant;

/** One comment of a thread; {@code system} marks provider-generated messages. */
public record Comment(
        String id,
        @Nullable String parentId,
        Identity author,
        String body,
        Instant createdAt,
        Instant updatedAt,
        boolean system) {}
