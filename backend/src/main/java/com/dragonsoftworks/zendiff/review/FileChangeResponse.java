package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;

import org.jspecify.annotations.Nullable;

/** One changed file of the shown revision. */
public record FileChangeResponse(
        String path,
        @Nullable String oldPath,
        ChangeKind kind,
        @Nullable String oldObjectId,
        @Nullable String newObjectId,
        @Nullable String trackingId) {}
