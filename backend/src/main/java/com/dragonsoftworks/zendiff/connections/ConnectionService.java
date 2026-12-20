package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionMapper;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRow;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRowService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProviders;

import lombok.RequiredArgsConstructor;

import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Connections: the provider check and the keychain run here, outside any transaction; each row
 * write is one {@link ConnectionRowService} transaction. Nothing is saved when the check fails.
 */
@Service
@RequiredArgsConstructor
public class ConnectionService {

    private final List<PullRequestProvider> providers;
    private final ConnectionRowService store;
    private final SecretStore secrets;
    private final ConnectionMapper mapper;

    public List<ProviderResponse> providers() {
        return providers.stream()
                .map(p ->
                        new ProviderResponse(
                                p.kind(), p.displayName(), p.capabilities(), p.guide()))
                .toList();
    }

    public List<ConnectionResponse> list() {
        return store.all().stream().map(this::toResponse).toList();
    }

    public ConnectionResponse get(UUID id) {
        return toResponse(store.get(id));
    }

    /** The active connection with its stored secret, empty when no connection is active. */
    Optional<ActiveConnection> active() {
        return store.active()
                .map(c ->
                        new ActiveConnection(
                                c.providerKind(),
                                new ConnectionTarget(c.serverUrl(), c.project()),
                                readSecret(c.id()).orElse("")));
    }

    /** Checks the token, saves the row, then the secret; a failed secret write removes the row. */
    public ConnectionResponse create(ConnectionCreateRequest request) {
        verify(
                request.providerKind(),
                new ConnectionTarget(request.serverUrl(), request.project()),
                request.token());
        var connection = store.create(request);
        try {
            storeSecret(connection.id(), request.token());
        } catch (ConnectionUnavailable e) {
            compensate(connection.id(), e);
            throw e;
        }
        return mapper.toResponse(connection, true);
    }

    /**
     * A blank or missing token keeps the stored one, unless the server or provider changes. A new
     * token is written before the row, so a failed keychain write never leaves a changed server
     * paired with the old token; a failed row update puts the previous token back.
     */
    public ConnectionResponse update(UUID id, ConnectionUpdateRequest request) {
        var current = store.get(id);
        if (!current.version().equals(request.version())) {
            throw new ConnectionConflict();
        }
        var target = new ConnectionTarget(request.serverUrl(), request.project());
        boolean keepsToken = request.token() == null || request.token().isBlank();
        String token = keepsToken ? storedTokenFor(current, request, target) : request.token();
        verify(request.providerKind(), target, token);
        if (keepsToken) {
            // storedTokenFor just read the secret, so it is set
            return mapper.toResponse(store.update(id, request), true);
        }
        String previous = readSecret(id).orElse(null);
        storeSecret(id, token);
        try {
            return mapper.toResponse(store.update(id, request), true);
        } catch (ConnectionConflict | ConnectionNotFound | DataAccessException e) {
            restoreSecret(id, previous, e);
            throw e;
        }
    }

    public ConnectionResponse setActive(UUID id) {
        return toResponse(store.setActive(id));
    }

    /** Removes the secret, then the row: a keychain failure leaves the row, never an orphan PAT. */
    public void delete(UUID id) {
        store.get(id);
        keychainRun(() -> secrets.delete(secretKey(id)));
        store.delete(id);
    }

    private String storedTokenFor(
            ConnectionRow current, ConnectionUpdateRequest request, ConnectionTarget target) {
        if (!current.serverUrl().equals(target.serverUrl())
                || current.providerKind() != request.providerKind()) {
            throw new ConnectionInvalid(
                    "connections.token-changed",
                    "Enter the token again when the server or provider changes",
                    "token");
        }
        return readSecret(current.id())
                .orElseThrow(() ->
                        new ConnectionInvalid(
                                "connections.token-required", "Enter the token", "token"));
    }

    private void verify(ProviderKind kind, ConnectionTarget target, String token) {
        PullRequestProvider provider =
                PullRequestProviders.find(providers, kind)
                        .orElseThrow(() ->
                                new ConnectionInvalid(
                                        "connections.unknown-provider",
                                        "Unknown provider " + kind.id(),
                                        "providerKind"));
        rejection(provider.check(target, token), provider, target)
                .ifPresent(e -> {
                    throw e;
                });
    }

    private static Optional<AppException> rejection(
            ConnectionCheck check, PullRequestProvider provider, ConnectionTarget target) {
        return switch (check.outcome()) {
            case OK -> Optional.empty();
            case UNAUTHORIZED ->
                    Optional.of(
                            new ConnectionForbidden(
                                    "connections.unauthorized", "The token was rejected"));
            case MISSING_SCOPE ->
                    Optional.of(
                            new ConnectionForbidden(
                                    "connections.forbidden",
                                    "The token lacks a scope",
                                    provider.guide().requiredScopes(),
                                    provider.guide().tokenPageUrl(target)));
            case PROJECT_NOT_FOUND -> Optional.of(new ConnectionNotFound("Project not found"));
            case THROTTLED ->
                    Optional.of(
                            new ConnectionThrottled(
                                    check.retryAfter() != null
                                            ? check.retryAfter()
                                            : PullRequestProviders.DEFAULT_RETRY_AFTER));
            case UNREACHABLE ->
                    Optional.of(
                            new ConnectionUnavailable(
                                    "connections.unavailable", "Server unreachable"));
        };
    }

    /** {@code previous} is null when no token was stored. */
    private void restoreSecret(UUID id, String previous, RuntimeException cause) {
        try {
            if (previous != null) {
                secrets.put(secretKey(id), previous);
            } else {
                secrets.delete(secretKey(id));
            }
        } catch (IllegalStateException e) {
            cause.addSuppressed(e);
        }
    }

    private void compensate(UUID id, ConnectionUnavailable cause) {
        try {
            store.delete(id);
        } catch (DataAccessException | ConnectionNotFound e) {
            cause.addSuppressed(e);
        }
    }

    private static String secretKey(UUID id) {
        return "connection." + id;
    }

    private Optional<String> readSecret(UUID id) {
        return keychain(() -> secrets.get(secretKey(id)));
    }

    private void storeSecret(UUID id, String token) {
        keychainRun(() -> secrets.put(secretKey(id), token));
    }

    private ConnectionResponse toResponse(ConnectionRow c) {
        boolean secretSet = keychain(() -> secrets.isSet(secretKey(c.id())));
        return mapper.toResponse(c, secretSet);
    }

    /** The one place a keychain failure becomes {@link ConnectionUnavailable}. */
    private static <T> T keychain(Supplier<T> call) {
        try {
            return call.get();
        } catch (IllegalStateException e) {
            throw ConnectionUnavailable.keychain(e);
        }
    }

    private static void keychainRun(Runnable call) {
        keychain(() -> {
            call.run();
            return null;
        });
    }
}
