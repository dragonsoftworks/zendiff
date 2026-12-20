package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.Identity;

import org.jspecify.annotations.Nullable;

import java.time.Instant;

/** One comment of a thread. */
public record CommentResponse(
        String id,
        @Nullable String parentId,
        Identity author,
        String body,
        Instant createdAt,
        Instant updatedAt,
        boolean system) {}
