package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.NotFound;

/**
 * No active connection, or the provider reported 404 for the project; {@link #gone()} for a deleted
 * item.
 */
public class ReviewNotFound extends NotFound {

    private static final long serialVersionUID = 1L;

    /** Creates a not-found failure with a user-facing message. */
    public ReviewNotFound(String message) {
        super("review.not-found", message);
    }

    private ReviewNotFound(String code, String message) {
        super(code, message);
    }

    /** The pull request, thread or file was deleted at the provider. */
    public static ReviewNotFound gone() {
        return new ReviewNotFound(
                "review.item-not-found", "This pull request, thread or file no longer exists.");
    }
}
