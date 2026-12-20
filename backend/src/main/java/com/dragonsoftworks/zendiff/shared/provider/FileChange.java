package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

/**
 * One changed file; a deleted file keeps its path with no new object id, an added one has no old
 * object id, and {@code trackingId} is opaque (null when unknown).
 */
public record FileChange(
        String path,
        @Nullable String oldPath,
        ChangeKind kind,
        @Nullable String oldObjectId,
        @Nullable String newObjectId,
        @Nullable String trackingId) {}
