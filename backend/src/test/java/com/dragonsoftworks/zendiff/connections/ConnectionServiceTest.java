package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionMapperImpl;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRow;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRowService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

class ConnectionServiceTest {

    private static final String URL = "https://dev.azure.com/acme";

    private final FakeProvider provider = new FakeProvider();
    private final ConnectionRowService rows = mock(ConnectionRowService.class);
    private final MemorySecretStore secrets = new MemorySecretStore();
    private final ConnectionService service =
            new ConnectionService(List.of(provider), rows, secrets, new ConnectionMapperImpl());

    private static ConnectionCreateRequest create() {
        return new ConnectionCreateRequest(ProviderKind.AZURE_DEVOPS, URL, "Web", "pat", null);
    }

    private static ConnectionUpdateRequest update(String token, String url, long version) {
        return new ConnectionUpdateRequest(
                ProviderKind.AZURE_DEVOPS, url, "Web", token, null, version);
    }

    private static ConnectionRow saved(UUID id, String url) {
        return new ConnectionRow(id, "n", ProviderKind.AZURE_DEVOPS, url, "Web", true, 0L);
    }

    @Test
    void listsProvidersWithTheirCapabilitiesAndGuide() {
        assertThat(service.providers())
                .containsExactly(
                        new ProviderResponse(
                                ProviderKind.AZURE_DEVOPS,
                                "Fake",
                                FakeProvider.CAPABILITIES,
                                FakeProvider.GUIDE));
    }

    @Test
    void missingScopeNamesTheScopesAndTheTokenPageOfTheServer() {
        provider.outcome.set(Outcome.MISSING_SCOPE);

        assertThatThrownBy(() -> service.create(create()))
                .isInstanceOfSatisfying(
                        ConnectionForbidden.class,
                        e ->
                                assertThat(e.getProperties())
                                        .containsEntry("requiredScopes", List.of("Code (Read)"))
                                        .containsEntry("tokenPageUrl", URL + "/tokens"));
    }

    @Test
    void createChecksThenSavesRowAndSecret() {
        UUID id = UUID.randomUUID();
        when(rows.create(any())).thenReturn(saved(id, URL));

        var response = service.create(create());

        assertThat(provider.lastSecret.get()).isEqualTo("pat");
        assertThat(response.secretSet()).isTrue();
        assertThat(secrets.data).containsEntry("connection." + id, "pat");
    }

    @Test
    void createAndUpdateDoNotReadTheSecretBackToReportIt() {
        var spy = new CountingSecretStore();
        var svc = new ConnectionService(List.of(provider), rows, spy, new ConnectionMapperImpl());
        UUID id = UUID.randomUUID();
        when(rows.create(any())).thenReturn(saved(id, URL));
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any())).thenReturn(saved(id, URL));

        assertThat(svc.create(create()).secretSet()).isTrue();
        assertThat(svc.update(id, update("new", URL, 0)).secretSet()).isTrue();
        assertThat(svc.update(id, update("", URL, 0)).secretSet()).isTrue();

        assertThat(spy.isSetCalls).isZero();
    }

    private static final class CountingSecretStore extends MemorySecretStore {
        int isSetCalls;

        @Override
        public boolean isSet(String key) {
            isSetCalls++;
            return super.isSet(key);
        }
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
        when(rows.create(any())).thenReturn(saved(id, URL));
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
        var cases =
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
        verify(rows, never()).create(any());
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

    @Test
    void updateWithEmptyTokenChecksTheStoredOne() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any())).thenReturn(saved(id, URL));
        secrets.data.put("connection." + id, "stored");

        service.update(id, update("", URL + "/", 0L));

        assertThat(provider.lastSecret.get()).isEqualTo("stored");
        verify(rows).update(any(), any());
    }

    @Test
    void updateWithEmptyTokenAndChangedServerIsRejectedOnToken() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, "https://other.example/acme"));

        for (String token : new String[] {null, "", "  "}) {
            assertThatThrownBy(() -> service.update(id, update(token, URL, 0L)))
                    .isInstanceOfSatisfying(
                            ConnectionInvalid.class,
                            e -> {
                                assertThat(e.getCode()).isEqualTo("connections.token-changed");
                                assertThat(e.getField()).isEqualTo("token");
                            });
        }
        assertThat(provider.calls.get()).isZero();
        verify(rows, never()).update(any(), any());
    }

    @Test
    void updateWithNewTokenChecksThatOneAndStoresIt() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any())).thenReturn(saved(id, URL));

        service.update(id, update("fresh", URL, 0L));

        assertThat(provider.lastSecret.get()).isEqualTo("fresh");
        assertThat(secrets.data).containsEntry("connection." + id, "fresh");
    }

    @Test
    void updateWithoutAnyTokenAsksForOne() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));

        assertThatThrownBy(() -> service.update(id, update(null, URL, 0L)))
                .isInstanceOfSatisfying(
                        ConnectionInvalid.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.token-required"));
        assertThat(provider.calls.get()).isZero();
    }

    @Test
    void staleVersionIsRejectedBeforeAnyProviderCall() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));

        assertThatThrownBy(() -> service.update(id, update("fresh", URL, 7L)))
                .isInstanceOf(ConnectionConflict.class);
        assertThat(provider.calls.get()).isZero();
        verify(rows, never()).update(any(), any());
    }

    @Test
    void failedCheckOnUpdateKeepsRow() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        provider.outcome.set(Outcome.UNAUTHORIZED);

        assertThatThrownBy(() -> service.update(id, update("x", URL, 0L)))
                .isInstanceOf(ConnectionForbidden.class);
        verify(rows, never()).update(any(), any());
    }
}
