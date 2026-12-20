package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionRepository;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionService;
import com.dragonsoftworks.zendiff.core.SecretStore;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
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

    @Autowired private ConnectionManager manager;
    @Autowired private ConnectionService service;
    @Autowired private ConnectionRepository repository;
    @Autowired private SecretStore secrets;

    @BeforeEach
    void clean() {
        repository.deleteAll();
    }

    private ConnectionResponse add(String token) {
        return manager.create(
                new ConnectionCreateRequest(
                        "fake",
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
                manager.update(
                        saved.id(),
                        new ConnectionUpdateRequest(
                                "fake",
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
                                        "fake", saved.serverUrl(), "P", null, null, 99)))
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
        assertThat(service.active()).isEmpty();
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

        var active = service.active().orElseThrow();

        assertThat(active.providerKind()).isEqualTo("fake");
        assertThat(active.target().serverUrl()).isEqualTo(first.serverUrl());
        assertThat(active.target().project()).isEqualTo("P");
        assertThat(active.secret()).isEqualTo("top-secret-1");
        assertThat(active.toString()).doesNotContain("top-secret-1");
    }

    @Test
    void activeWithMissingSecretStillReturnsConnectionWithEmptySecret() {
        var first = add("top-secret-1");
        secrets.delete("connection." + first.id());

        var active = service.active().orElseThrow();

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
}
