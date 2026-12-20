package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapper;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProviders;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Loads open pull requests for the active connection; carries no transaction. */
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
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var userId =
                    executor.submit(() -> provider.currentUserId(active.target(), active.secret()));
            var pullRequests =
                    executor.submit(
                            () -> provider.openPullRequests(active.target(), active.secret()));
            String currentUserId = await(userId);
            return await(pullRequests).stream().map(pr -> toResponse(pr, currentUserId)).toList();
        }
    }

    /** Waits for a provider call; a provider failure becomes the module's exception. */
    private static <T> T await(Future<T> call) {
        RuntimeException failure;
        try {
            return call.get();
        } catch (ExecutionException e) {
            failure =
                    e.getCause() instanceof ProviderFailure providerFailure
                            ? mapFailure(providerFailure)
                            : new IllegalStateException("Provider call failed", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            failure = new ReviewUnavailable("Interrupted", e);
        }
        throw failure;
    }

    private PullRequestProvider findProvider(ProviderKind kind) {
        return PullRequestProviders.find(providers, kind)
                .orElseThrow(() -> new ReviewUnavailable("Unknown provider " + kind.id()));
    }

    private PullRequestResponse toResponse(PullRequestSummary pr, String currentUserId) {
        boolean mine =
                currentUserId != null
                        && pr.authorId() != null
                        && currentUserId.equalsIgnoreCase(pr.authorId());
        return mapper.toResponse(pr, mine);
    }

    private static AppException mapFailure(ProviderFailure e) {
        return switch (e.getOutcome()) {
            case UNAUTHORIZED ->
                    new ReviewForbidden("review.unauthorized", "The token was rejected");
            case MISSING_SCOPE ->
                    new ReviewForbidden("review.forbidden", "The token lacks a scope");
            case PROJECT_NOT_FOUND -> new ReviewNotFound("Project not found");
            case THROTTLED ->
                    new ReviewThrottled(
                            e.getRetryAfter() != null
                                    ? e.getRetryAfter()
                                    : PullRequestProviders.DEFAULT_RETRY_AFTER);
            case UNREACHABLE, OK -> new ReviewUnavailable("Server unreachable");
        };
    }
}
