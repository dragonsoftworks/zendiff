package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionMapperImpl;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRow;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRowService;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.MarkdownFlavor;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Create, update and list behaviour for {@link ConnectionService}. */
class ConnectionServiceTest {

    static final String URL = "https://dev.azure.com/acme";

    private final FakeProvider provider = new FakeProvider();
    private final ConnectionRowService rows = mock(ConnectionRowService.class);
    private final MemorySecretStore secrets = new MemorySecretStore();
    private final ConnectionService service =
            new ConnectionService(List.of(provider), rows, secrets, new ConnectionMapperImpl());

    static ConnectionCreateRequest create() {
        return new ConnectionCreateRequest(ProviderKind.AZURE_DEVOPS, URL, "Web", "pat", null);
    }

    static ConnectionUpdateRequest update(String token, String url, long version) {
        return new ConnectionUpdateRequest(
                ProviderKind.AZURE_DEVOPS, url, "Web", token, null, version);
    }

    static ConnectionRow saved(UUID id, String url) {
        return new ConnectionRow(id, "n", ProviderKind.AZURE_DEVOPS, url, "Web", true, 0L);
    }

    @Test
    void listsProvidersWithTheirCapabilitiesAndGuide() {
        assertThat(service.providers())
                .containsExactly(
                        new ProviderResponse(
                                ProviderKind.AZURE_DEVOPS,
                                "Azure DevOps",
                                new Capabilities(
                                        true,
                                        true,
                                        true,
                                        true,
                                        List.of(
                                                ReviewDecision.APPROVE,
                                                ReviewDecision.APPROVE_WITH_SUGGESTIONS,
                                                ReviewDecision.WAIT,
                                                ReviewDecision.REJECT,
                                                ReviewDecision.RESET),
                                        false,
                                        true,
                                        MarkdownFlavor.COMMONMARK,
                                        List.of(CredentialKind.PERSONAL_ACCESS_TOKEN)),
                                new ProviderGuide(
                                        List.of(
                                                "https://dev.azure.com/your-organization",
                                                "https://devops.example.com/tfs/DefaultCollection"),
                                        ProviderGuide.SERVER_URL + "/_usersSettings/tokens",
                                        List.of("Code (Read & Write)"))));
    }

    @Test
    void createChecksThenSavesRowAndSecret() {
        UUID id = UUID.randomUUID();
        when(rows.create(any(), any(), eq(true))).thenReturn(saved(id, URL));

        var response = service.create(create());

        assertThat(provider.lastSecret.get()).isEqualTo("pat");
        assertThat(response.secretSet()).isTrue();
        assertThat(secrets.data).containsEntry("connection." + id, "pat");
    }

    @Test
    void createTrimsThePaddedTokenBeforeCheckAndStore() {
        UUID id = UUID.randomUUID();
        when(rows.create(any(), any(), eq(true))).thenReturn(saved(id, URL));

        service.create(
                new ConnectionCreateRequest(
                        ProviderKind.AZURE_DEVOPS, URL, "Web", " \tpat\r\n", null));

        assertThat(provider.lastSecret.get()).isEqualTo("pat");
        assertThat(secrets.data).containsEntry("connection." + id, "pat");
    }

    @Test
    void updateTrimsThePaddedTokenBeforeCheckAndStore() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any(), any())).thenReturn(saved(id, URL));

        service.update(id, update("  new\r\n", URL, 0));

        assertThat(provider.lastSecret.get()).isEqualTo("new");
        assertThat(secrets.data).containsEntry("connection." + id, "new");
    }

    @Test
    void createRetriesInactiveWhenFirstActiveInsertRaces() {
        UUID id = UUID.randomUUID();
        var inactive = new ConnectionRow(id, "n", ProviderKind.AZURE_DEVOPS, URL, "Web", false, 0L);
        when(rows.create(any(), eq(new ConnectionTarget(URL, "Web")), eq(true)))
                .thenThrow(
                        new DataIntegrityViolationException(
                                "UNIQUE constraint failed: connection.active"));
        when(rows.create(any(), eq(new ConnectionTarget(URL, "Web")), eq(false)))
                .thenReturn(inactive);

        var response = service.create(create());

        assertThat(response.active()).isFalse();
        assertThat(secrets.data).containsEntry("connection." + id, "pat");
        verify(rows).create(any(), eq(new ConnectionTarget(URL, "Web")), eq(false));
    }

    @Test
    void createDoesNotRetryOnAnUnrelatedIntegrityViolation() {
        when(rows.create(any(), any(), eq(true)))
                .thenThrow(new DataIntegrityViolationException("NOT NULL constraint failed"));

        assertThatThrownBy(() -> service.create(create()))
                .isInstanceOf(DataIntegrityViolationException.class);
        verify(rows, never()).create(any(), any(), eq(false));
    }

    @Test
    void unrelatedIllegalStateIsNotReadAsKeychainUnavailable() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        var svc =
                new ConnectionService(
                        List.of(provider),
                        rows,
                        new ThrowingIsSetStore(),
                        new ConnectionMapperImpl());

        assertThatThrownBy(() -> svc.get(id)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void secretStoreFailureBecomesKeychainUnavailable() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        secrets.broken.set(true);

        assertThatThrownBy(() -> service.get(id))
                .isInstanceOfSatisfying(
                        ConnectionUnavailable.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.keychain-unavailable"));
    }

    @Test
    void activeIdNeedsNoKeychain() {
        UUID id = UUID.randomUUID();
        when(rows.active()).thenReturn(Optional.of(saved(id, URL)));
        secrets.broken.set(true);

        assertThat(service.activeId()).contains(id);
    }

    @Test
    void createAndUpdateDoNotReadTheSecretBackToReportIt() {
        var spy = new CountingSecretStore();
        var svc = new ConnectionService(List.of(provider), rows, spy, new ConnectionMapperImpl());
        UUID id = UUID.randomUUID();
        when(rows.create(any(), any(), anyBoolean())).thenReturn(saved(id, URL));
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any(), any())).thenReturn(saved(id, URL));

        assertThat(svc.create(create()).secretSet()).isTrue();
        assertThat(svc.update(id, update("new", URL, 0)).secretSet()).isTrue();
        assertThat(svc.update(id, update("", URL, 0)).secretSet()).isTrue();

        assertThat(spy.isSetCalls).isZero();
    }

    @Test
    void updateWithEmptyTokenChecksTheStoredOne() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any(), any())).thenReturn(saved(id, URL));
        secrets.data.put("connection." + id, "stored");

        service.update(id, update("", URL + "/", 0L));

        assertThat(provider.lastSecret.get()).isEqualTo("stored");
        verify(rows).update(any(), any(), eq(new ConnectionTarget(URL, "Web")));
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
        verify(rows, never()).update(any(), any(), any());
    }

    @Test
    void updateWithNewTokenChecksThatOneAndStoresIt() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        when(rows.update(any(), any(), any())).thenReturn(saved(id, URL));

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
        verify(rows, never()).update(any(), any(), any());
    }

    @Test
    void failedCheckOnUpdateKeepsRow() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(saved(id, URL));
        provider.outcome.set(Outcome.UNAUTHORIZED);

        assertThatThrownBy(() -> service.update(id, update("x", URL, 0L)))
                .isInstanceOf(ConnectionForbidden.class);
        verify(rows, never()).update(any(), any(), any());
    }

    private static final class CountingSecretStore extends MemorySecretStore {
        int isSetCalls;

        @Override
        public boolean isSet(String key) {
            isSetCalls++;
            return super.isSet(key);
        }
    }

    private static final class ThrowingIsSetStore extends MemorySecretStore {
        @Override
        public boolean isSet(String key) {
            throw new IllegalStateException("not the keychain");
        }
    }
}
