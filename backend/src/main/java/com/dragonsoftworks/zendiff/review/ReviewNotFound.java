package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.NotFound;

/** No active connection, or the provider reported 404 for the project. */
public class ReviewNotFound extends NotFound {

    private static final long serialVersionUID = 1L;

    public ReviewNotFound(String message) {
        super("review.not-found", message);
    }
}
