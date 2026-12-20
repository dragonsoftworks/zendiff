package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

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
                                    ConnectionException.invalid(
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
                                ConnectionException.invalid(
                                        "connections.unknown-provider",
                                        "Unknown provider " + kind,
                                        "providerKind"));
        ConnectionCheck check = provider.check(new ConnectionTarget(serverUrl, project), token);
        rejection(check.outcome())
                .ifPresent(e -> {
                    throw e;
                });
    }

    private static Optional<ConnectionException> rejection(Outcome outcome) {
        return switch (outcome) {
            case OK -> Optional.empty();
            case UNAUTHORIZED ->
                    Optional.of(
                            ConnectionException.invalid(
                                    "connections.token-rejected",
                                    "The token was rejected",
                                    "token"));
            case MISSING_SCOPE ->
                    Optional.of(
                            ConnectionException.invalid(
                                    "connections.token-missing-scope",
                                    "The token lacks a scope",
                                    "token"));
            case PROJECT_NOT_FOUND ->
                    Optional.of(
                            ConnectionException.invalid(
                                    "connections.project-not-found",
                                    "Project not found",
                                    "project"));
            case UNREACHABLE ->
                    Optional.of(
                            new ConnectionException(
                                    HttpStatus.BAD_GATEWAY,
                                    "connections.unavailable",
                                    "Server unreachable",
                                    null));
        };
    }
}
