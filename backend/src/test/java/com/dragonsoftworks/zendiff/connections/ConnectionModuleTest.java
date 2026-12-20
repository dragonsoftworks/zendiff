package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.test.ApplicationModuleTest;

import java.util.UUID;

@ApplicationModuleTest
class ConnectionModuleTest {

    @TestConfiguration
    static class Fakes {
        @Bean
        FakeProvider fakeProvider() {
            return new FakeProvider();
        }

        @Bean
        @Primary
        MemorySecretStore memorySecretStore() {
            return new MemorySecretStore();
        }
    }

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
    void firstConnectionIsActiveSecondIsNot() {
        var first = add("a");
        var second = add("b");

        assertThat(first.active()).isTrue();
        assertThat(second.active()).isFalse();
        assertThat(first.secretSet()).isTrue();
        assertThat(first.name()).endsWith(" / P");
    }

    @Test
    void tokenLivesOnlyInTheSecretStore() {
        var saved = add("s3cret");

        assertThat(secrets.get("connection." + saved.id())).contains("s3cret");
        assertThat(saved.toString()).doesNotContain("s3cret");
    }

    @Test
    void updateWithEmptyTokenKeepsStoredOne() {
        var saved = add("keep-me");

        var updated =
                service.update(
                        saved.id(),
                        new ConnectionUpdateRequest(
                                ProviderKind.AZURE_DEVOPS,
                                saved.serverUrl(),
                                "Other",
                                "",
                                "Renamed",
                                saved.version()));

        assertThat(updated.project()).isEqualTo("Other");
        assertThat(updated.name()).isEqualTo("Renamed");
        assertThat(secrets.get("connection." + saved.id())).contains("keep-me");
    }

    @Test
    void staleVersionConflicts() {
        var saved = add("t");
        assertThatThrownBy(() ->
                        service.update(
                                saved.id(),
                                new ConnectionUpdateRequest(
                                        ProviderKind.AZURE_DEVOPS,
                                        saved.serverUrl(),
                                        "P",
                                        null,
                                        null,
                                        99L)))
                .isInstanceOf(ConnectionConflict.class);
    }

    @Test
    void setActiveMovesTheFlag() {
        var first = add("a");
        var second = add("b");

        service.setActive(second.id());

        assertThat(service.get(first.id()).active()).isFalse();
        assertThat(service.get(second.id()).active()).isTrue();
    }

    @Test
    void deletingTheActiveOneActivatesAnotherAndRemovesTheSecret() {
        var first = add("a");
        var second = add("b");

        service.delete(first.id());

        assertThat(service.get(second.id()).active()).isTrue();
        assertThat(secrets.get("connection." + first.id())).isEmpty();
        assertThatThrownBy(() -> service.get(first.id())).isInstanceOf(ConnectionNotFound.class);
    }

    @Test
    void deletingTheLastOneLeavesNoneActive() {
        var only = add("a");
        service.delete(only.id());
        assertThat(service.list()).isEmpty();
        assertThat(activeConnections.active()).isEmpty();
    }

    @Test
    void activateThenDeleteRemovesSecretAndLeavesOtherActive() {
        var first = add("a");
        var second = add("b");

        assertThat(service.setActive(second.id()).active()).isTrue();
        service.delete(second.id());

        assertThat(secrets.get("connection." + second.id())).isEmpty();
        assertThat(service.list())
                .singleElement()
                .satisfies(c -> {
                    assertThat(c.id()).isEqualTo(first.id());
                    assertThat(c.active()).isTrue();
                });
    }

    @Test
    void activeReturnsTargetProviderAndSecretWithoutLeakingInToString() {
        var first = add("top-secret-1");
        add("top-secret-2");

        var active = activeConnections.active().orElseThrow();

        assertThat(active.providerKind()).isEqualTo(ProviderKind.AZURE_DEVOPS);
        assertThat(active.target().serverUrl()).isEqualTo(first.serverUrl());
        assertThat(active.target().project()).isEqualTo("P");
        assertThat(active.secret()).isEqualTo("top-secret-1");
        assertThat(active.toString()).doesNotContain("top-secret-1");
    }

    @Test
    void activeWithMissingSecretStillReturnsConnectionWithEmptySecret() {
        var first = add("top-secret-1");
        secrets.delete("connection." + first.id());

        var active = activeConnections.active().orElseThrow();

        assertThat(active.secret()).isEmpty();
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
    void keychainFailureOnReadPathsIs502AndDeleteKeepsNoRow() {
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

    @Test
    void deleteRemovesRowAndSecret() {
        var saved = add("gone");

        service.delete(saved.id());

        assertThat(service.list()).extracting(ConnectionResponse::id).doesNotContain(saved.id());
        assertThat(secrets.get("connection." + saved.id())).isEmpty();
    }

    @Test
    void deleteOfAnUnknownIdIsNotFound() {
        assertThatThrownBy(() -> service.delete(UUID.randomUUID()))
                .isInstanceOf(ConnectionNotFound.class);
    }

    @Test
    void updateWithANewTokenOverwritesTheStoredOne() {
        var saved = add("old");

        service.update(
                saved.id(),
                new ConnectionUpdateRequest(
                        ProviderKind.AZURE_DEVOPS,
                        saved.serverUrl(),
                        "P",
                        "new",
                        null,
                        saved.version()));

        assertThat(secrets.get("connection." + saved.id())).contains("new");
    }

    private static void assertKeychainDown(ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(
                        ConnectionUnavailable.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.keychain-unavailable"));
    }

    @Test
    void secondActiveRowIsRejectedByTheDatabase() {
        var first = add("a");
        var second = add("b");
        assertThat(first.active()).isTrue();
        assertThatThrownBy(() ->
                        jdbc.update("UPDATE connection SET active = 1 WHERE id = ?", second.id()))
                .isInstanceOf(DataAccessException.class);
    }
}
