package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.core.concurrency.BoundedFanOut;
import com.dragonsoftworks.zendiff.review.ReviewForbidden;
import com.dragonsoftworks.zendiff.review.ReviewNotFound;
import com.dragonsoftworks.zendiff.review.ReviewThrottled;
import com.dragonsoftworks.zendiff.review.ReviewUnavailable;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderRejections;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProviders;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.function.Supplier;

/**
 * Resolves the active connection and its provider, and turns a provider failure into the module's
 * exceptions; the one place that mapping lives.
 */
@Component
@RequiredArgsConstructor
public class ProviderAccess {

    private static final ProviderRejections<AppException> REJECTIONS = new Rejections();

    private final List<PullRequestProvider> providers;
    private final ActiveConnectionService connections;

    /** The active connection and its provider; fails when none is active or its token is gone. */
    public ProviderSession session() {
        ActiveConnection active =
                connections.active().orElseThrow(() -> new ReviewNotFound("No active connection"));
        if (active.secret() == null || active.secret().isBlank()) {
            throw REJECTIONS.unauthorized();
        }
        PullRequestProvider provider =
                PullRequestProviders.find(providers, active.providerKind())
                        .orElseThrow(() ->
                                new ReviewUnavailable(
                                        "Unknown provider " + active.providerKind().id()));
        return new ProviderSession(active, provider);
    }

    /** Runs one provider call; a failure becomes the module's exception. */
    public <T> T call(ProviderSession session, Supplier<T> call) {
        try {
            return call.get();
        } catch (ProviderFailure e) {
            throw map(e, session);
        }
    }

    /** Runs one provider call with no result. */
    public void run(ProviderSession session, Runnable call) {
        call(
                session,
                () -> {
                    call.run();
                    return Boolean.TRUE;
                });
    }

    /** Waits for the fan-out; the first failure becomes the module's exception. */
    public void join(ProviderSession session, BoundedFanOut fanOut) {
        call(
                session,
                () -> {
                    fanOut.join(e -> new ProviderFailure(Outcome.UNREACHABLE, "interrupted", e));
                    return Boolean.TRUE;
                });
    }

    private static AppException map(ProviderFailure e, ProviderSession session) {
        return REJECTIONS
                .of(e.getOutcome(), e.getRetryAfter(), e, session.provider(), session.target())
                .orElseGet(() -> REJECTIONS.unreachable(e));
    }

    private static final class Rejections implements ProviderRejections<AppException> {

        @Override
        public AppException unauthorized() {
            return new ReviewForbidden("review.unauthorized", "The token was rejected");
        }

        @Override
        public AppException missingScope(List<String> scopes, @Nullable String pageUrl) {
            return new ReviewForbidden(
                    "review.forbidden", "The token lacks a scope", scopes, pageUrl);
        }

        @Override
        public AppException projectNotFound() {
            return new ReviewNotFound("Project not found");
        }

        @Override
        public AppException notFound() {
            return ReviewNotFound.gone();
        }

        @Override
        public AppException throttled(Duration retryAfter) {
            return new ReviewThrottled(retryAfter);
        }

        @Override
        public AppException unreachable(@Nullable Throwable cause) {
            return cause == null
                    ? new ReviewUnavailable("Server unreachable")
                    : new ReviewUnavailable("Server unreachable", cause);
        }
    }
}
