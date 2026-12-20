package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.test.ApplicationModuleTest;

import java.util.UUID;

@ApplicationModuleTest
@Import(ConnectionModuleFakes.class)
class ConnectionModuleTest {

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
