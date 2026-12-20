package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

import java.time.Instant;

/** One pushed iteration of a pull request; ordered oldest first, the latest is the last. */
public record Revision(
        String id,
        int ordinal,
        String baseSha,
        String headSha,
        @Nullable String startSha,
        Instant createdAt) {}
