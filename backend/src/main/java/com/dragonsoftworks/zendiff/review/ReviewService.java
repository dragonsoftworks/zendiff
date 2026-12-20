package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapper;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFanOut;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProviders;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.concurrent.Future;

/**
 * Loads open pull requests for the active connection; carries no transaction. The current user and
 * the pull requests load in parallel; when one call fails the other is cancelled.
 */
@Service
@RequiredArgsConstructor
public class ReviewService {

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
        return mapper.toResponse(pr, mine);
    }

    private static AppException mapFailure(
            ProviderFailure e, PullRequestProvider provider, ActiveConnection active) {
        return switch (e.getOutcome()) {
            case UNAUTHORIZED ->
                    new ReviewForbidden("review.unauthorized", "The token was rejected");
            case MISSING_SCOPE -> {
                ProviderGuide guide = provider.guide();
                yield new ReviewForbidden(
                        "review.forbidden",
                        "The token lacks a scope",
                        guide.requiredScopes(),
                        guide.tokenPageUrl(active.target()));
            }
            case PROJECT_NOT_FOUND -> new ReviewNotFound("Project not found");
            case THROTTLED ->
                    new ReviewThrottled(
                            e.getRetryAfter() != null
                                    ? e.getRetryAfter()
                                    : PullRequestProviders.DEFAULT_RETRY_AFTER);
            case UNREACHABLE, OK -> new ReviewUnavailable("Server unreachable", e);
        };
    }
}
