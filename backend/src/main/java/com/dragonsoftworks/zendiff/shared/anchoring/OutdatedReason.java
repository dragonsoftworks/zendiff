package com.dragonsoftworks.zendiff.shared.anchoring;

/** Why an anchor no longer fits the latest revision. */
public enum OutdatedReason {
    /** Some anchored lines changed, or the range was split by inserted lines. */
    EDITED,
    /** Every anchored line was removed and nothing replaced them. */
    DELETED
}
