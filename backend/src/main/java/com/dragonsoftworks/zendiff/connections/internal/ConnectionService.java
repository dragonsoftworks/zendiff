package com.dragonsoftworks.zendiff.connections.internal;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ConnectionConflict;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionException;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionResponse;
import com.dragonsoftworks.zendiff.connections.ConnectionUpdateRequest;
import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Connection rows and their keychain secrets; makes no provider call (see ConnectionManager). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ConnectionService {

    private final ConnectionRepository connections;
    private final SecretStore secrets;

    public List<ConnectionResponse> list() {
        return connections.findAllByOrderByCreatedAtAscIdAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    public ConnectionResponse get(UUID id) {
        return toResponse(find(id));
    }

    /** The stored token of a connection, empty when none is stored. */
    public Optional<String> secretOf(UUID id) {
        find(id);
        return readSecret(id);
    }

    /** The active connection with its stored secret, empty when no connection is active. */
    public Optional<ActiveConnection> active() {
        return connections.findByActiveTrue().stream()
                .findFirst()
                .map(c ->
                        new ActiveConnection(
                                c.getProviderKind(),
                                new ConnectionTarget(c.getServerUrl(), c.getProject()),
                                readSecret(c.getId()).orElse("")));
    }

    @Transactional
    public ConnectionResponse create(ConnectionCreateRequest request) {
        boolean first = connections.count() == 0;
        var connection =
                new SavedConnection(
                        nameOrDefault(request.name(), request.serverUrl(), request.project()),
                        request.providerKind(),
                        request.serverUrl(),
                        request.project(),
                        first);
        connections.saveAndFlush(connection);
        storeSecret(connection.getId(), request.token());
        return toResponse(connection);
    }

    /** A blank or missing token keeps the stored one. */
    @Transactional
    public ConnectionResponse update(UUID id, ConnectionUpdateRequest request) {
        var connection = find(id);
        if (connection.getVersion() != request.version()) {
            throw new ConnectionConflict();
        }
        connection.update(
                nameOrDefault(request.name(), request.serverUrl(), request.project()),
                request.providerKind(),
                request.serverUrl(),
                request.project());
        connections.saveAndFlush(connection);
        if (request.token() != null && !request.token().isBlank()) {
            storeSecret(id, request.token());
        }
        return toResponse(connection);
    }

    @Transactional
    public ConnectionResponse setActive(UUID id) {
        var target = find(id);
        connections.findByActiveTrue().stream()
                .filter(c -> !c.getId().equals(id))
                .forEach(c -> c.setActive(false));
        connections.flush();
        target.setActive(true);
        return toResponse(target);
    }

    /** Removes the row and its secret; an active connection hands over to another, if any. */
    @Transactional
    public void delete(UUID id) {
        var connection = find(id);
        boolean wasActive = connection.isActive();
        connections.delete(connection);
        connections.flush();
        if (wasActive) {
            connections
                    .findFirstByIdNotOrderByCreatedAtAscIdAsc(id)
                    .ifPresent(c -> c.setActive(true));
        }
        try {
            secrets.delete(secretKey(id));
        } catch (IllegalStateException e) {
            throw ConnectionException.keychain(e);
        }
    }

    static String secretKey(UUID id) {
        return "connection." + id;
    }

    /** {@code {org} / {project}}: the org is the last path segment of the URL, else its host. */
    static String defaultName(String serverUrl, String project) {
        String org = serverUrl;
        try {
            URI uri = URI.create(serverUrl.trim());
            String path = uri.getPath() == null ? "" : uri.getPath().replaceAll("/+$", "");
            org =
                    path.isEmpty()
                            ? String.valueOf(uri.getHost())
                            : path.substring(path.lastIndexOf('/') + 1);
        } catch (IllegalArgumentException e) {
            org = serverUrl;
        }
        return org + " / " + project;
    }

    private static String nameOrDefault(String name, String serverUrl, String project) {
        return name == null || name.isBlank() ? defaultName(serverUrl, project) : name.trim();
    }

    private SavedConnection find(UUID id) {
        return connections.findById(id).orElseThrow(ConnectionNotFound::new);
    }

    private Optional<String> readSecret(UUID id) {
        try {
            return secrets.get(secretKey(id));
        } catch (IllegalStateException e) {
            throw ConnectionException.keychain(e);
        }
    }

    private void storeSecret(UUID id, String token) {
        try {
            secrets.put(secretKey(id), token);
        } catch (IllegalStateException e) {
            throw ConnectionException.keychain(e);
        }
    }

    private ConnectionResponse toResponse(SavedConnection c) {
        boolean secretSet;
        try {
            secretSet = secrets.isSet(secretKey(c.getId()));
        } catch (IllegalStateException e) {
            throw ConnectionException.keychain(e);
        }
        return new ConnectionResponse(
                c.getId(),
                c.getName(),
                c.getProviderKind(),
                c.getServerUrl(),
                c.getProject(),
                c.isActive(),
                secretSet,
                c.getVersion());
    }
}
