package com.dragonsoftworks.zendiff.connections.internal;

import com.dragonsoftworks.zendiff.connections.ConnectionConflict;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionUpdateRequest;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Connection rows only; every method is one transaction and none touches the keychain. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ConnectionRowService {

    private final ConnectionRepository connections;
    private final ConnectionMapper mapper;

    public List<ConnectionRow> all() {
        return connections.findAllByOrderByCreatedAtAscIdAsc().stream().map(mapper::toRow).toList();
    }

    public ConnectionRow get(UUID id) {
        return mapper.toRow(find(id));
    }

    public Optional<ConnectionRow> active() {
        return connections.findByActiveTrue().stream().findFirst().map(mapper::toRow);
    }

    private SavedConnection find(UUID id) {
        return connections.findById(id).orElseThrow(ConnectionNotFound::new);
    }

    @Transactional
    public ConnectionRow create(ConnectionCreateRequest request) {
        boolean first = connections.count() == 0;
        var target = new ConnectionTarget(request.serverUrl(), request.project());
        var connection =
                new SavedConnection(
                        nameOrDefault(request.name(), target),
                        request.providerKind(),
                        target.serverUrl(),
                        target.project(),
                        first);
        return mapper.toRow(connections.saveAndFlush(connection));
    }

    @Transactional
    public ConnectionRow update(UUID id, ConnectionUpdateRequest request) {
        var connection = find(id);
        if (!connection.getVersion().equals(request.version())) {
            throw new ConnectionConflict();
        }
        var target = new ConnectionTarget(request.serverUrl(), request.project());
        connection.update(
                nameOrDefault(request.name(), target),
                request.providerKind(),
                target.serverUrl(),
                target.project());
        return mapper.toRow(connections.saveAndFlush(connection));
    }

    @Transactional
    public ConnectionRow setActive(UUID id) {
        var target = find(id);
        connections.findByActiveTrue().stream()
                .filter(c -> !c.getId().equals(id))
                .forEach(c -> c.setActive(false));
        connections.flush();
        target.setActive(true);
        return mapper.toRow(connections.saveAndFlush(target));
    }

    /** Removes the row; an active connection hands over to another, if any. */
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
    }

    private static String nameOrDefault(String name, ConnectionTarget target) {
        return name == null || name.isBlank() ? target.defaultName() : name.trim();
    }
}
