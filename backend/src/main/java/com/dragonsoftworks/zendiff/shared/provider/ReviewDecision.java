package com.dragonsoftworks.zendiff.shared.provider;

/**
 * A reviewer's decision on a pull request; each provider maps it to its own values. On a reviewer,
 * {@code RESET} reads as "no decision yet".
 */
public enum ReviewDecision {
    APPROVE,
    APPROVE_WITH_SUGGESTIONS,
    WAIT,
    REJECT,
    COMMENT,
    RESET
}
