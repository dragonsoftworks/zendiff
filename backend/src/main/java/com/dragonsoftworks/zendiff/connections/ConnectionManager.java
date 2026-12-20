package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Test and save: the provider call runs here, outside any transaction, then ConnectionService
 * writes in its own. Nothing is saved when the check fails.
 */
@Service
@RequiredArgsConstructor
public class ConnectionManager {

    private static final Duration DEFAULT_RETRY_AFTER = Duration.ofSeconds(60);

    private final List<PullRequestProvider> providers;
    private final ConnectionService connections;

    public List<ProviderResponse> providers() {
        return providers.stream()
                .map(p -> new ProviderResponse(p.kind(), p.displayName()))
                .toList();
    }

    public List<ConnectionResponse> list() {
        return connections.list();
    }

    public ConnectionResponse get(UUID id) {
        return connections.get(id);
    }

    public ConnectionResponse setActive(UUID id) {
        return connections.setActive(id);
    }

    public void delete(UUID id) {
        connections.delete(id);
    }

    public ConnectionResponse create(ConnectionCreateRequest request) {
        verify(request.providerKind(), request.serverUrl(), request.project(), request.token());
        return connections.create(request);
    }

    public ConnectionResponse update(UUID id, ConnectionUpdateRequest request) {
        String token = request.token();
        if (token == null || token.isBlank()) {
            token =
                    connections
                            .secretOf(id)
                            .orElseThrow(() ->
                                    new ConnectionInvalid(
                                            "connections.token-required",
                                            "Enter the token",
                                            "token"));
        }
        verify(request.providerKind(), request.serverUrl(), request.project(), token);
        return connections.update(id, request);
    }

    private void verify(String kind, String serverUrl, String project, String token) {
        PullRequestProvider provider =
                providers.stream()
                        .filter(p -> p.kind().equals(kind))
                        .findFirst()
                        .orElseThrow(() ->
                                new ConnectionInvalid(
                                        "connections.unknown-provider",
                                        "Unknown provider " + kind,
                                        "providerKind"));
        ConnectionCheck check = provider.check(new ConnectionTarget(serverUrl, project), token);
        rejection(check)
                .ifPresent(e -> {
                    throw e;
                });
    }

    private static Optional<AppException> rejection(ConnectionCheck check) {
        return switch (check.outcome()) {
            case OK -> Optional.empty();
            case UNAUTHORIZED ->
                    Optional.of(
                            new ConnectionForbidden(
                                    "connections.unauthorized", "The token was rejected"));
            case MISSING_SCOPE ->
                    Optional.of(
                            new ConnectionForbidden(
                                    "connections.forbidden", "The token lacks a scope"));
            case PROJECT_NOT_FOUND -> Optional.of(new ConnectionNotFound("Project not found"));
            case THROTTLED ->
                    Optional.of(
                            new ConnectionThrottled(
                                    check.retryAfter() != null
                                            ? check.retryAfter()
                                            : DEFAULT_RETRY_AFTER));
            case UNREACHABLE ->
                    Optional.of(
                            new ConnectionUnavailable(
                                    "connections.unavailable", "Server unreachable"));
        };
    }
}
