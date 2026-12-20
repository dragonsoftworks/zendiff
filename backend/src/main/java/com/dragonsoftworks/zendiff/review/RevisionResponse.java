package com.dragonsoftworks.zendiff.review;

import org.jspecify.annotations.Nullable;

import java.time.Instant;

/** One pushed revision; {@code startSha} is null when the provider has no start commit. */
public record RevisionResponse(
        String id,
        int ordinal,
        String baseSha,
        String headSha,
        @Nullable String startSha,
        Instant createdAt) {}
