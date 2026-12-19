package com.dragonsoftworks.zendiff.shared.anchoring;

/**
 * A line range on one side of a file, 1-based and inclusive.
 *
 * @param side the diff side the range refers to
 * @param startLine first anchored line, at least 1
 * @param endLine last anchored line, at least {@code startLine}
 */
public record Anchor(Side side, int startLine, int endLine) {

    public Anchor {
        if (side == null) {
            throw new IllegalArgumentException("side is required");
        }
        if (startLine < 1 || endLine < startLine) {
            throw new IllegalArgumentException("invalid line range " + startLine + ".." + endLine);
        }
    }
}
