package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnections;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;

/** Loads open pull requests for the active connection; carries no transaction. */
@Service
@RequiredArgsConstructor
public class ReviewService {

    private final List<PullRequestProvider> providers;
    private final ActiveConnections connections;

    public List<PullRequestResponse> openPullRequests() {
        ActiveConnection active =
                connections
                        .active()
                        .orElseThrow(() ->
                                new ReviewException(
                                        HttpStatus.NOT_FOUND,
                                        "connections.not-found",
                                        "No active connection"));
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
                .orElseThrow(() ->
                        new ReviewException(
                                HttpStatus.BAD_GATEWAY,
                                "connections.unavailable",
                                "Unknown provider " + kind));
    }

    private static PullRequestResponse toResponse(PullRequestSummary pr, String currentUserId) {
        boolean mine =
                currentUserId != null
                        && pr.authorId() != null
                        && currentUserId.equalsIgnoreCase(pr.authorId());
        return new PullRequestResponse(
                pr.id(),
                pr.title(),
                pr.draft(),
                pr.repo(),
                pr.author(),
                pr.source(),
                pr.target(),
                pr.createdAt(),
                mine,
                pr.url());
    }

    private static ReviewException mapFailure(ProviderFailure e) {
        return switch (e.getOutcome()) {
            case UNAUTHORIZED, MISSING_SCOPE ->
                    new ReviewException(
                            HttpStatus.BAD_GATEWAY,
                            "connections.token-rejected",
                            "The token was rejected");
            case PROJECT_NOT_FOUND ->
                    new ReviewException(
                            HttpStatus.BAD_GATEWAY, "connections.unavailable", "Project not found");
            case UNREACHABLE, OK ->
                    new ReviewException(
                            HttpStatus.BAD_GATEWAY,
                            "connections.unavailable",
                            "Server unreachable");
        };
    }
}
