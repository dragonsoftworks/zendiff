package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

import java.time.Instant;
import java.util.List;

/** A discussion thread; deleted comments and empty threads are dropped by the provider. */
public record CommentThread(
        String id,
        ThreadAnchor anchor,
        @Nullable String revisionId,
        ThreadStatus status,
        boolean resolvable,
        List<Comment> comments,
        Instant updatedAt) {

    public CommentThread {
        comments = List.copyOf(comments);
    }
}
