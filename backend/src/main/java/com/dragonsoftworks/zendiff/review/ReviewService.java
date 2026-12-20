package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapper;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFanOut;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.ProviderRejections;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProviders;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.Future;

/**
 * Loads open pull requests for the active connection; carries no transaction. The current user and
 * the pull requests load in parallel; when one call fails the other is cancelled.
 */
@Service
@RequiredArgsConstructor
public class ReviewService {

    private static final ProviderRejections<AppException> REJECTIONS = new Rejections();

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

    private final List<PullRequestProvider> providers;
    private final ActiveConnectionService connections;
    private final PullRequestMapper mapper;

    public List<PullRequestResponse> openPullRequests() {
        ActiveConnection active =
                connections.active().orElseThrow(() -> new ReviewNotFound("No active connection"));
        if (active.secret() == null || active.secret().isBlank()) {
            throw new ReviewForbidden("review.unauthorized", "Missing token for active connection");
        }
        PullRequestProvider provider = findProvider(active.providerKind());
        ProviderFanOut fanOut = new ProviderFanOut(2);
        Future<CurrentUser> user =
                fanOut.fork(() -> provider.currentUser(active.target(), active.secret()));
        Future<List<PullRequestSummary>> pullRequests =
                fanOut.fork(() -> provider.openPullRequests(active.target(), active.secret()));
        try {
            fanOut.join();
        } catch (ProviderFailure e) {
            throw mapFailure(e, provider, active);
        }
        String userId = user.resultNow().identity().id();
        return pullRequests.resultNow().stream().map(pr -> toResponse(pr, userId)).toList();
    }

    private PullRequestProvider findProvider(ProviderKind kind) {
        return PullRequestProviders.find(providers, kind)
                .orElseThrow(() -> new ReviewUnavailable("Unknown provider " + kind.id()));
    }

    private PullRequestResponse toResponse(PullRequestSummary pr, String userId) {
        boolean mine =
                userId != null
                        && !userId.isBlank()
                        && pr.author().id() != null
                        && userId.equalsIgnoreCase(pr.author().id());
        return mapper.toResponse(pr, mine, myDecision(pr, userId));
    }

    /** The current user's decision as a reviewer; {@code RESET} and no entry both mean none. */
    private static @Nullable ReviewDecision myDecision(PullRequestSummary pr, String userId) {
        if (userId == null || userId.isBlank()) {
            return null;
        }
        return pr.reviewers().stream()
                .filter(r ->
                        r.identity().id() != null && userId.equalsIgnoreCase(r.identity().id()))
                .map(Reviewer::decision)
                .filter(d -> d != ReviewDecision.RESET)
                .findFirst()
                .orElse(null);
    }

    private static AppException mapFailure(
            ProviderFailure e, PullRequestProvider provider, ActiveConnection active) {
        return REJECTIONS
                .of(e.getOutcome(), e.getRetryAfter(), e, provider, active.target())
                .orElseGet(() -> REJECTIONS.unreachable(e));
    }
}
