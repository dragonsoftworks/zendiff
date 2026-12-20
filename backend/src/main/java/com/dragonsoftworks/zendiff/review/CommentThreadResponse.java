package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.jspecify.annotations.Nullable;

import java.time.Instant;
import java.util.List;

/** A discussion thread with its anchor and comments. */
public record CommentThreadResponse(
        String id,
        ThreadAnchor anchor,
        @Nullable String revisionId,
        ThreadStatus status,
        boolean resolvable,
        List<CommentResponse> comments,
        Instant updatedAt) {}
