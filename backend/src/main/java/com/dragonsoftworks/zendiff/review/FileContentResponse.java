package com.dragonsoftworks.zendiff.review;

import org.jspecify.annotations.Nullable;

/** File content; {@code text} only for {@code TEXT}, {@code lineCount} 0 for binary content. */
public record FileContentResponse(
        FileContentKind kind, @Nullable String text, long sizeBytes, int lineCount) {}
