package com.dragonsoftworks.zendiff.review;

import static org.mockito.Mockito.mock;

import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapperImpl;
import com.dragonsoftworks.zendiff.review.internal.ReviewMapperImpl;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import java.util.List;

/** Builds review services by hand, as the unit tests do, without a Spring context. */
final class ReviewTestSupport {

    private ReviewTestSupport() {}

    static ReviewService reviewService(
            List<PullRequestProvider> providers, ActiveConnectionService connections) {
        return new ReviewService(
                new ProviderAccess(providers, connections),
                new PullRequestMapperImpl(),
                new ReviewMapperImpl(),
                mock(ReviewStateService.class));
    }
}
