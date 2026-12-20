package com.dragonsoftworks.zendiff.review;

/** How a file's content is delivered: as text, flagged binary, or too large to show. */
public enum FileContentKind {
    TEXT,
    BINARY,
    TOO_LARGE
}
