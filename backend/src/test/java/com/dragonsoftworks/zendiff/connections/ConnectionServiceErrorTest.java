package com.dragonsoftworks.zendiff.connections;

import static com.dragonsoftworks.zendiff.connections.ConnectionServiceTest.URL;
import static com.dragonsoftworks.zendiff.connections.ConnectionServiceTest.create;
import static com.dragonsoftworks.zendiff.connections.ConnectionServiceTest.saved;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionMapperImpl;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRowService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

/** Delete, keychain failure and provider outcome-mapping tests for {@link ConnectionService}. */
class ConnectionServiceErrorTest {

    private final FakeProvider provider = new FakeProvider();
    private final ConnectionRowService rows = mock(ConnectionRowService.class);
    private final MemorySecretStore secrets = new MemorySecretStore();
    private final ConnectionService service =
            new ConnectionService(List.of(provider), rows, secrets, new ConnectionMapperImpl());

    @Test
    void missingScopeNamesTheScopesAndTheTokenPageOfTheServer() {
        provider.outcome.set(Outcome.MISSING_SCOPE);

        assertThatThrownBy(() -> service.create(create()))
                .isInstanceOfSatisfying(
                        ConnectionForbidden.class,
                        e ->
                                assertThat(e.getProperties())
                                        .containsEntry(
                                                "requiredScopes", List.of("Code (Read & Write)"))
                                        .containsEntry(
                                                "tokenPageUrl", URL + "/_usersSettings/tokens"));
    }

    @Test
    void forbiddenOmitsTokenPageUrlWhenNullOrBlank() {
        var nullUrl =
                new ConnectionForbidden(
                        "connections.forbidden", "Missing scope", List.of("Code (Read)"), null);
        var blankUrl =
                new ConnectionForbidden(
                        "connections.forbidden", "Missing scope", List.of("Code (Read)"), "  ");

        assertThat(nullUrl.getProperties())
                .containsEntry("requiredScopes", List.of("Code (Read)"))
                .doesNotContainKey("tokenPageUrl");
        assertThat(blankUrl.getProperties())
                .containsEntry("requiredScopes", List.of("Code (Read)"))
                .doesNotContainKey("tokenPageUrl");
    }

    @Test
    void deleteRemovesTheSecretBeforeTheRow() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        secrets.data.put("connection." + id, "pat");

        service.delete(id);

        assertThat(secrets.data).doesNotContainKey("connection." + id);
        verify(rows).delete(id);
    }

    @Test
    void failedKeychainDeleteKeepsTheRowSoNoTokenIsOrphaned() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        secrets.data.put("connection." + id, "pat");
        secrets.broken.set(true);

        assertThatThrownBy(() -> service.delete(id)).isInstanceOf(ConnectionUnavailable.class);

        verify(rows, never()).delete(id);
        assertThat(secrets.data).containsKey("connection." + id);
    }

    @Test
    void failedKeychainWriteOnCreateRemovesTheRow() {
        UUID id = UUID.randomUUID();
        when(rows.create(any(), any(), anyBoolean())).thenReturn(saved(id, URL));
        secrets.broken.set(true);

        assertThatThrownBy(() -> service.create(create()))
                .isInstanceOfSatisfying(
                        ConnectionUnavailable.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.keychain-unavailable"));
        verify(rows).delete(id);
    }

    @Test
    void failedCheckMapsToDesktopStatusAndCodeAndSavesNothing() {
        record Case(
                Outcome outcome,
                Duration retryAfter,
                Class<? extends AppException> type,
                String code,
                int status) {}
        List<Case> cases =
                List.of(
                        new Case(
                                Outcome.UNAUTHORIZED,
                                null,
                                ConnectionForbidden.class,
                                "connections.unauthorized",
                                403),
                        new Case(
                                Outcome.MISSING_SCOPE,
                                null,
                                ConnectionForbidden.class,
                                "connections.forbidden",
                                403),
                        new Case(
                                Outcome.PROJECT_NOT_FOUND,
                                null,
                                ConnectionNotFound.class,
                                "connections.not-found",
                                404),
                        new Case(
                                Outcome.THROTTLED,
                                Duration.ofSeconds(45),
                                ConnectionThrottled.class,
                                "connections.throttled",
                                503),
                        new Case(
                                Outcome.UNREACHABLE,
                                null,
                                ConnectionUnavailable.class,
                                "connections.unavailable",
                                502));
        for (Case c : cases) {
            provider.outcome.set(c.outcome());
            provider.retryAfter.set(c.retryAfter());
            assertThatThrownBy(() -> service.create(create()))
                    .isInstanceOfSatisfying(
                            c.type(),
                            e -> {
                                assertThat(e.getCode()).isEqualTo(c.code());
                                assertThat(e.getStatus().value()).isEqualTo(c.status());
                                if (e instanceof ConnectionThrottled throttled) {
                                    assertThat(throttled.getRetryAfter()).isEqualTo(c.retryAfter());
                                }
                            });
        }
        verify(rows, never()).create(any(), any(), anyBoolean());
    }

    @Test
    void throttledWithoutRetryAfterUsesFallbackDuration() {
        provider.outcome.set(Outcome.THROTTLED);
        provider.retryAfter.set(null);

        assertThatThrownBy(() -> service.create(create()))
                .isInstanceOfSatisfying(
                        ConnectionThrottled.class,
                        e -> assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(60)));
    }

    @Test
    void unregisteredProviderIsRejectedOnProviderKind() {
        var empty = new ConnectionService(List.of(), rows, secrets, new ConnectionMapperImpl());
        assertThatThrownBy(() -> empty.create(create()))
                .isInstanceOfSatisfying(
                        ConnectionInvalid.class,
                        e -> {
                            assertThat(e.getCode()).isEqualTo("connections.unknown-provider");
                            assertThat(e.getField()).isEqualTo("providerKind");
                        });
    }
}
