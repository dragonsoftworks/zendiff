package com.dragonsoftworks.zendiff.shared.anchoring;

/** Where an anchor lands on a later revision. */
public sealed interface Placement {

    /** The anchor as shown on the later revision (its best-known position when outdated). */
    Anchor anchor();

    /**
     * The anchored lines survive unchanged and adjacent.
     *
     * @param anchor the same lines on the later revision
     */
    record Placed(Anchor anchor) implements Placement {

        public Placed {
            if (anchor == null) {
                throw new IllegalArgumentException("anchor is required");
            }
        }
    }

    /**
     * The anchored lines changed.
     *
     * @param anchor best-known position on the later revision
     * @param reason why the anchor is outdated
     */
    record Outdated(Anchor anchor, OutdatedReason reason) implements Placement {

        public Outdated {
            if (anchor == null) {
                throw new IllegalArgumentException("anchor is required");
            }
            if (reason == null) {
                throw new IllegalArgumentException("reason is required");
            }
        }
    }
}
