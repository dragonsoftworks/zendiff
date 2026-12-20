package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnections;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapper;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;

/** Loads open pull requests for the active connection; carries no transaction. */
@Service
@RequiredArgsConstructor
public class ReviewService {

    private static final Duration DEFAULT_RETRY_AFTER = Duration.ofSeconds(60);

    private final List<PullRequestProvider> providers;
    private final ActiveConnections connections;
    private final PullRequestMapper mapper;

    public List<PullRequestResponse> openPullRequests() {
        ActiveConnection active =
                connections.active().orElseThrow(() -> new ReviewNotFound("No active connection"));
        if (active.secret() == null || active.secret().isBlank()) {
            throw new ReviewForbidden("review.unauthorized", "Missing token for active connection");
        }
        PullRequestProvider provider = findProvider(active.providerKind());
        try {
            String currentUserId = provider.currentUserId(active.target(), active.secret());
            return provider.openPullRequests(active.target(), active.secret()).stream()
                    .map(pr -> toResponse(pr, currentUserId))
                    .toList();
        } catch (ProviderFailure e) {
            throw mapFailure(e);
        }
    }

    private PullRequestProvider findProvider(String kind) {
        return providers.stream()
                .filter(p -> p.kind().equals(kind))
                .findFirst()
                .orElseThrow(() -> new ReviewUnavailable("Unknown provider " + kind));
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
                            e.getRetryAfter() != null ? e.getRetryAfter() : DEFAULT_RETRY_AFTER);
            case UNREACHABLE, OK -> new ReviewUnavailable("Server unreachable");
        };
    }
}
