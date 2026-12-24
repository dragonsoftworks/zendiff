package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionMapper;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRow;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRowService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.core.SecretStoreException;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.ProviderRejections;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProviders;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.Duration;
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

    private static final ProviderRejections<AppException> REJECTIONS = new Rejections();

    private static final class Rejections implements ProviderRejections<AppException> {
        @Override
        public AppException unauthorized() {
            return new ConnectionForbidden("connections.unauthorized", "The token was rejected");
        }

        @Override
        public AppException missingScope(List<String> scopes, @Nullable String pageUrl) {
            return new ConnectionForbidden(
                    "connections.forbidden", "The token lacks a scope", scopes, pageUrl);
        }

        @Override
        public AppException projectNotFound() {
            return new ConnectionNotFound("Project not found");
        }

        @Override
        public AppException notFound() {
            return new ConnectionNotFound("Not found");
        }

        @Override
        public AppException throttled(Duration retryAfter) {
            return new ConnectionThrottled(retryAfter);
        }

        @Override
        public AppException unreachable(@Nullable Throwable cause) {
            return cause == null
                    ? new ConnectionUnavailable("connections.unavailable", "Server unreachable")
                    : new ConnectionUnavailable(
                            "connections.unavailable", "Server unreachable", cause);
        }
    }

    private final List<PullRequestProvider> providers;
    private final ConnectionRowService store;
    private final SecretStore secrets;
    private final ConnectionMapper mapper;

    /** Returns the providers the app ships, for the connection form. */
    public List<ProviderResponse> providers() {
        return providers.stream()
                .map(p ->
                        new ProviderResponse(
                                p.kind(), p.displayName(), p.capabilities(), p.guide()))
                .toList();
    }

    /** Returns every saved connection; a token is never part of it. */
    public List<ConnectionResponse> list() {
        return store.all().stream().map(this::toResponse).toList();
    }

    /** Returns one saved connection; fails with not-found when the id is unknown. */
    public ConnectionResponse get(UUID id) {
        return toResponse(store.get(id));
    }

    /** The active connection with its stored secret, empty when no connection is active. */
    Optional<ActiveConnection> active() {
        return store.active()
                .map(c ->
                        new ActiveConnection(
                                c.id(),
                                c.providerKind(),
                                new ConnectionTarget(c.serverUrl(), c.project()),
                                readSecret(c.id()).orElse("")));
    }

    /** The active connection's id, empty when none is active; no keychain read. */
    Optional<UUID> activeId() {
        return store.active().map(ConnectionRow::id);
    }

    /** Checks the token, saves the row, then the secret; a failed secret write removes the row. */
    public ConnectionResponse create(ConnectionCreateRequest request) {
        var target = new ConnectionTarget(request.serverUrl(), request.project());
        String token = request.token().strip();
        verify(request.providerKind(), target, token);
        // Row first, then secret: @UuidGenerator assigns the id on save, and the secret key needs
        // it. If the secret write fails the row is deleted; if that delete fails too, the row
        // shows secretSet=false and asks for the token again, never a wrong secret.
        ConnectionRow connection = createRow(request, target);
        try {
            storeSecret(connection.id(), token);
        } catch (ConnectionUnavailable e) {
            compensate(connection.id(), e);
            throw e;
        }
        return mapper.toResponse(connection, true);
    }

    private ConnectionRow createRow(ConnectionCreateRequest request, ConnectionTarget target) {
        try {
            return store.create(request, target, true);
        } catch (DataIntegrityViolationException e) {
            if (!violatesSingleActive(e)) {
                throw e;
            }
            // Two creates raced on an empty DB and hit uq_connection_single_active; retry inactive.
            return store.create(request, target, false);
        }
    }

    /** SQLite names the column of a unique index ({@code connection.active}), not the index. */
    static boolean violatesSingleActive(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            String message = t.getMessage();
            if (message != null
                    && (message.contains("uq_connection_single_active")
                            || message.contains("connection.active"))) {
                return true;
            }
        }
        return false;
    }

    /**
     * A blank or missing token keeps the stored one, unless the server or provider changes. A new
     * token is written before the row, so a failed keychain write never leaves a changed server
     * paired with the old token; a failed row update puts the previous token back.
     */
    public ConnectionResponse update(UUID id, ConnectionUpdateRequest request) {
        ConnectionRow current = store.get(id);
        var target = new ConnectionTarget(request.serverUrl(), request.project());
        boolean keepsToken = request.token() == null || request.token().isBlank();
        String token =
                keepsToken
                        ? storedToken(current, request.providerKind(), target)
                        : request.token().strip();
        verify(request.providerKind(), target, token);
        if (keepsToken) {
            // storedToken just read the secret, so it is set
            return mapper.toResponse(store.update(id, request, target), true);
        }
        Runnable restore = secretRestorer(id);
        storeSecret(id, token);
        try {
            return mapper.toResponse(store.update(id, request, target), true);
        } catch (ConnectionNotFound | DataAccessException e) {
            restoreSecret(restore, e);
            throw e;
        }
    }

    /**
     * The projects the token can see. Nothing is stored. A blank token reads the stored one of
     * {@code connectionId}, never for another server or provider.
     */
    public List<ProjectResponse> projects(ProjectListRequest request) {
        var target = new ConnectionTarget(request.serverUrl(), null);
        boolean blank = request.token() == null || request.token().isBlank();
        String token = blank ? storedTokenFor(request, target) : request.token().strip();
        PullRequestProvider provider = provider(request.providerKind());
        try {
            return provider.projects(target, token).stream()
                    .map(p -> new ProjectResponse(p.id(), p.name()))
                    .toList();
        } catch (ProviderFailure e) {
            throw REJECTIONS
                    .of(e.getOutcome(), e.getRetryAfter(), e, provider, target)
                    .orElseGet(() -> REJECTIONS.unreachable(e));
        }
    }

    private String storedTokenFor(ProjectListRequest request, ConnectionTarget target) {
        if (request.connectionId() == null) {
            throw new ConnectionInvalid("connections.token-required", "Enter the token", "token");
        }
        return storedToken(store.get(request.connectionId()), request.providerKind(), target);
    }

    /** Makes the connection the active one; fails with not-found when the id is unknown. */
    public ConnectionResponse setActive(UUID id) {
        return toResponse(store.setActive(id));
    }

    /** Removes the secret, then the row: a keychain failure leaves the row, never an orphan PAT. */
    public void delete(UUID id) {
        store.get(id);
        keychainRun(() -> secrets.delete(secretKey(id)));
        store.delete(id);
    }

    private String storedToken(ConnectionRow current, ProviderKind kind, ConnectionTarget target) {
        if (!current.serverUrl().equals(target.serverUrl()) || current.providerKind() != kind) {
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

    private PullRequestProvider provider(ProviderKind kind) {
        return PullRequestProviders.find(providers, kind)
                .orElseThrow(() ->
                        new ConnectionInvalid(
                                "connections.unknown-provider",
                                "Unknown provider " + kind.id(),
                                "providerKind"));
    }

    private void verify(ProviderKind kind, ConnectionTarget target, String token) {
        PullRequestProvider provider = provider(kind);
        ConnectionCheck check = provider.check(target, token);
        REJECTIONS
                .of(check.outcome(), check.retryAfter(), null, provider, target)
                .ifPresent(e -> {
                    throw e;
                });
    }

    /** Reads the secret now and returns what puts it back: the old token, or no token. */
    private Runnable secretRestorer(UUID id) {
        String key = secretKey(id);
        return readSecret(id)
                .<Runnable>map(previous -> () -> secrets.put(key, previous))
                .orElseGet(() -> () -> secrets.delete(key));
    }

    private void restoreSecret(Runnable restore, RuntimeException cause) {
        try {
            restore.run();
        } catch (SecretStoreException e) {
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
        } catch (SecretStoreException e) {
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
