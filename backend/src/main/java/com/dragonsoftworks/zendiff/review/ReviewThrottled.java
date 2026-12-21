package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.Throttled;

import java.time.Duration;

/** The provider rate-limited a pull request request (HTTP 429). */
public class ReviewThrottled extends Throttled {

    private static final long serialVersionUID = 1L;

    /** Creates a throttling failure; the caller may retry after the given time. */
    public ReviewThrottled(Duration retryAfter) {
        super("review.throttled", "Rate limited by provider", retryAfter);
    }
}
