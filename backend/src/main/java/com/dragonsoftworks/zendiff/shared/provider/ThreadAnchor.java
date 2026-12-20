package com.dragonsoftworks.zendiff.shared.provider;

import com.dragonsoftworks.zendiff.shared.anchoring.Side;

import org.jspecify.annotations.Nullable;

/**
 * Where a thread sits: the pull request, a file, or a line range of one side of a file. The
 * constructor rejects a combination the kind does not allow.
 */
public record ThreadAnchor(
        AnchorKind kind,
        @Nullable String path,
        @Nullable Side side,
        @Nullable Integer startLine,
        @Nullable Integer endLine) {

    public ThreadAnchor {
        if (!isValid(kind, path, side, startLine, endLine)) {
            throw new IllegalArgumentException("Invalid anchor for kind " + kind);
        }
    }

    /** Whether the fields are allowed together for {@code kind}. */
    public static boolean isValid(
            AnchorKind kind,
            @Nullable String path,
            @Nullable Side side,
            @Nullable Integer startLine,
            @Nullable Integer endLine) {
        return switch (kind) {
            case PULL_REQUEST ->
                    path == null && side == null && startLine == null && endLine == null;
            case FILE -> path != null && side == null && startLine == null && endLine == null;
            case LINE ->
                    path != null
                            && side != null
                            && startLine != null
                            && endLine != null
                            && startLine >= 1
                            && startLine <= endLine;
        };
    }
}
