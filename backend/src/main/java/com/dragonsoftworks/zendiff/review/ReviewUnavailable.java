package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.Unavailable;

/** The provider failed or could not be reached while loading pull requests. */
public class ReviewUnavailable extends Unavailable {

    private static final long serialVersionUID = 1L;

    public ReviewUnavailable(String message) {
        super("review.unavailable", message);
    }

    public ReviewUnavailable(String message, Throwable cause) {
        super("review.unavailable", message, cause);
    }
}
