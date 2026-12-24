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
        ConnectionResponse first = add("a");
        ConnectionResponse second = add("b");

        assertThat(first.active()).isTrue();
        assertThat(second.active()).isFalse();
        assertThat(first.secretSet()).isTrue();
        assertThat(first.name()).endsWith(" / P");
    }

    @Test
    void tokenLivesOnlyInTheSecretStore() {
        ConnectionResponse saved = add("s3cret");

        assertThat(secrets.get("connection." + saved.id())).contains("s3cret");
        assertThat(saved.toString()).doesNotContain("s3cret");
    }

    @Test
    void updateWithEmptyTokenKeepsStoredOne() {
        ConnectionResponse saved = add("keep-me");

        ConnectionResponse updated =
                service.update(
                        saved.id(),
                        new ConnectionUpdateRequest(
                                ProviderKind.AZURE_DEVOPS,
                                saved.serverUrl(),
                                "Other",
                                "",
                                "Renamed"));

        assertThat(updated.project()).isEqualTo("Other");
        assertThat(updated.name()).isEqualTo("Renamed");
        assertThat(secrets.get("connection." + saved.id())).contains("keep-me");
    }

    @Test
    void setActiveMovesTheFlag() {
        ConnectionResponse first = add("a");
        ConnectionResponse second = add("b");

        service.setActive(second.id());

        assertThat(service.get(first.id()).active()).isFalse();
        assertThat(service.get(second.id()).active()).isTrue();
    }

    @Test
    void deletingTheActiveOneActivatesAnotherAndRemovesTheSecret() {
        ConnectionResponse first = add("a");
        ConnectionResponse second = add("b");

        service.delete(first.id());

        assertThat(service.get(second.id()).active()).isTrue();
        assertThat(secrets.get("connection." + first.id())).isEmpty();
        assertThatThrownBy(() -> service.get(first.id())).isInstanceOf(ConnectionNotFound.class);
    }

    @Test
    void deletingTheLastOneLeavesNoneActive() {
        ConnectionResponse only = add("a");
        service.delete(only.id());
        assertThat(service.list()).isEmpty();
        assertThat(activeConnections.active()).isEmpty();
    }

    @Test
    void activateThenDeleteRemovesSecretAndLeavesOtherActive() {
        ConnectionResponse first = add("a");
        ConnectionResponse second = add("b");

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
        ConnectionResponse first = add("top-secret-1");
        add("top-secret-2");

        ActiveConnection active = activeConnections.active().orElseThrow();

        assertThat(active.providerKind()).isEqualTo(ProviderKind.AZURE_DEVOPS);
        assertThat(active.target().serverUrl()).isEqualTo(first.serverUrl());
        assertThat(active.target().project()).isEqualTo("P");
        assertThat(active.secret()).isEqualTo("top-secret-1");
        assertThat(active.toString()).doesNotContain("top-secret-1");
    }

    @Test
    void activeWithMissingSecretStillReturnsConnectionWithEmptySecret() {
        ConnectionResponse first = add("top-secret-1");
        secrets.delete("connection." + first.id());

        ActiveConnection active = activeConnections.active().orElseThrow();

        assertThat(active.secret()).isEmpty();
    }

    @Test
    void deleteRemovesRowAndSecret() {
        ConnectionResponse saved = add("gone");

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
        ConnectionResponse saved = add("old");

        service.update(
                saved.id(),
                new ConnectionUpdateRequest(
                        ProviderKind.AZURE_DEVOPS, saved.serverUrl(), "P", "new", null));

        assertThat(secrets.get("connection." + saved.id())).contains("new");
    }

    @Test
    void secondActiveRowIsRejectedByTheDatabase() {
        ConnectionResponse first = add("a");
        ConnectionResponse second = add("b");
        assertThat(first.active()).isTrue();
        assertThatThrownBy(() ->
                        jdbc.update("UPDATE connection SET active = 1 WHERE id = ?", second.id()))
                .isInstanceOf(DataAccessException.class);
    }
}
