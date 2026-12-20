package com.dragonsoftworks.zendiff.review;

import java.time.Instant;

/**
 * A stored draft; {@code key} is {@code pr}, {@code file:<path>:<side>:<line>} or {@code
 * reply:<threadId>}.
 */
public record DraftResponse(String key, String body, Instant updatedAt) {}
