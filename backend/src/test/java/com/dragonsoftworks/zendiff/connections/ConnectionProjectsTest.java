package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionMapperImpl;
import com.dragonsoftworks.zendiff.connections.internal.ConnectionRowService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

/** Listing the projects of a token, typed or stored, and how a failure is mapped. */
class ConnectionProjectsTest {

    private static final String URL = ConnectionServiceTest.URL;

    private final FakeProvider provider = new FakeProvider();
    private final ConnectionRowService rows = mock(ConnectionRowService.class);
    private final MemorySecretStore secrets = new MemorySecretStore();
    private final ConnectionService service =
            new ConnectionService(List.of(provider), rows, secrets, new ConnectionMapperImpl());

    private static ProjectListRequest request(String url, String token, UUID id) {
        return new ProjectListRequest(ProviderKind.AZURE_DEVOPS, url, token, id);
    }

    @Test
    void aTypedTokenListsTheProjectsSortedByName() {
        assertThat(service.projects(request(URL, " typed ", null)))
                .extracting(ProjectResponse::name)
                .containsExactly("Api", "Sample Project", "web");
        assertThat(provider.lastSecret.get()).isEqualTo("typed");
        assertThat(provider.lastProjectsUrl.get()).isEqualTo(URL);
    }

    @Test
    void aBlankTokenUsesTheStoredOneOfTheConnection() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(ConnectionServiceTest.saved(id, URL));
        secrets.put("connection." + id, "stored");

        assertThat(service.projects(request(URL, "", id))).hasSize(3);
        assertThat(provider.lastSecret.get()).isEqualTo("stored");
    }

    @Test
    void theStoredTokenNeverGoesToAnotherServer() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(ConnectionServiceTest.saved(id, URL));
        secrets.put("connection." + id, "stored");

        assertThatThrownBy(() -> service.projects(request("https://other.example/org", null, id)))
                .isInstanceOfSatisfying(
                        ConnectionInvalid.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.token-changed"));
        assertThat(provider.calls.get()).isZero();
    }

    @Test
    void aBlankTokenWithoutAConnectionNeedsTheToken() {
        assertThatThrownBy(() -> service.projects(request(URL, null, null)))
                .isInstanceOfSatisfying(
                        ConnectionInvalid.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.token-required"));
    }

    @Test
    void aMissingStoredTokenNeedsTheToken() {
        UUID id = UUID.randomUUID();
        when(rows.get(id)).thenReturn(ConnectionServiceTest.saved(id, URL));

        assertThatThrownBy(() -> service.projects(request(URL, "", id)))
                .isInstanceOfSatisfying(
                        ConnectionInvalid.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.token-required"));
    }

    @Test
    void aRejectedTokenIsConnectionsUnauthorized() {
        provider.outcome.set(Outcome.UNAUTHORIZED);

        assertThatThrownBy(() -> service.projects(request(URL, "t", null)))
                .isInstanceOfSatisfying(
                        ConnectionForbidden.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.unauthorized"));
    }

    @Test
    void anUnreachableServerIsConnectionsUnavailable() {
        provider.outcome.set(Outcome.UNREACHABLE);

        assertThatThrownBy(() -> service.projects(request(URL, "t", null)))
                .isInstanceOfSatisfying(
                        ConnectionUnavailable.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.unavailable"));
    }

    @Test
    void throttlingIsConnectionsThrottled() {
        provider.outcome.set(Outcome.THROTTLED);

        assertThatThrownBy(() -> service.projects(request(URL, "t", null)))
                .isInstanceOf(ConnectionThrottled.class);
    }
}
