package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

/** A thread to create with its first comment. */
public record NewThread(
        ThreadAnchor anchor,
        @Nullable String revisionId,
        @Nullable String trackingId,
        String body) {}
