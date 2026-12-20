package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.test.ApplicationModuleTest;

import java.util.UUID;

/** Keychain failures around save, update, read and delete leave row and secret consistent. */
@ApplicationModuleTest
@Import(ConnectionModuleFakes.class)
class ConnectionKeychainModuleTest {

    @Autowired private ConnectionService service;
    @Autowired private ActiveConnectionService activeConnections;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private SecretStore secrets;

    @BeforeEach
    void clean() {
        jdbc.update("DELETE FROM connection");
    }

    private ConnectionResponse add(String token) {
        return service.create(
                new ConnectionCreateRequest(
                        ProviderKind.AZURE_DEVOPS,
                        "https://dev.azure.com/org-" + UUID.randomUUID(),
                        "P",
                        token,
                        null));
    }

    @Test
    void keychainFailureOnSaveRollsBackTheRow() {
        var store = (MemorySecretStore) secrets;
        store.broken.set(true);
        try {
            assertThatThrownBy(() -> add("x"))
                    .isInstanceOfSatisfying(
                            ConnectionUnavailable.class,
                            e ->
                                    assertThat(e.getCode())
                                            .isEqualTo("connections.keychain-unavailable"));
        } finally {
            store.broken.set(false);
        }
        assertThat(service.list()).isEmpty();
        // the create order is row, then secret (@UuidGenerator assigns the id on save); a failed
        // secret write deletes the row again
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM connection", Integer.class)).isZero();
    }

    @Test
    void keychainFailureOnUpdateWithNewTokenLeavesTheRowUnchanged() {
        var saved = add("old");
        var store = (MemorySecretStore) secrets;
        store.broken.set(true);
        try {
            assertKeychainDown(() ->
                    service.update(
                            saved.id(),
                            new ConnectionUpdateRequest(
                                    ProviderKind.AZURE_DEVOPS,
                                    "https://elsewhere.example/org",
                                    "P",
                                    "new",
                                    null,
                                    saved.version())));
        } finally {
            store.broken.set(false);
        }
        assertThat(service.get(saved.id()).serverUrl()).isEqualTo(saved.serverUrl());
        assertThat(secrets.get("connection." + saved.id())).contains("old");
    }

    @Test
    void staleVersionWithNewTokenRestoresThePreviousToken() {
        var saved = add("old");

        assertThatThrownBy(() ->
                        service.update(
                                saved.id(),
                                new ConnectionUpdateRequest(
                                        ProviderKind.AZURE_DEVOPS,
                                        saved.serverUrl(),
                                        "P",
                                        "new",
                                        null,
                                        99L)))
                .isInstanceOf(ConnectionConflict.class);

        assertThat(secrets.get("connection." + saved.id())).contains("old");
    }

    @Test
    void keychainFailureOnReadPathsIs502AndDeleteKeepsRowAndSecret() {
        var saved = add("a");
        var store = (MemorySecretStore) secrets;
        store.broken.set(true);
        try {
            assertKeychainDown(() -> service.list());
            assertKeychainDown(() -> service.get(saved.id()));
            assertKeychainDown(() -> activeConnections.active());
            assertKeychainDown(() -> service.delete(saved.id()));
        } finally {
            store.broken.set(false);
        }
        // the secret goes first, so a failed delete leaves the row and the token together
        assertThat(service.list()).extracting(ConnectionResponse::id).contains(saved.id());
        assertThat(secrets.get("connection." + saved.id())).contains("a");
    }

    private static void assertKeychainDown(ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(
                        ConnectionUnavailable.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.keychain-unavailable"));
    }
}
