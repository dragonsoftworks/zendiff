package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

class ConnectionManagerTest {

    private final FakeProvider provider = new FakeProvider();
    private final ConnectionService service = mock(ConnectionService.class);
    private final ConnectionManager manager = new ConnectionManager(List.of(provider), service);

    private static ConnectionCreateRequest create() {
        return new ConnectionCreateRequest(
                "fake", "https://dev.azure.com/acme", "Web", "pat", null);
    }

    private static ConnectionUpdateRequest update(String token) {
        return new ConnectionUpdateRequest(
                "fake", "https://dev.azure.com/acme", "Web", token, null, 0);
    }

    @Test
    void listsProviders() {
        assertThat(manager.providers()).containsExactly(new ProviderResponse("fake", "Fake"));
    }

    @Test
    void savesOnlyAfterSuccessfulCheck() {
        var saved = mock(ConnectionResponse.class);
        when(service.create(any())).thenReturn(saved);

        assertThat(manager.create(create())).isSameAs(saved);
        assertThat(provider.lastSecret.get()).isEqualTo("pat");
    }

    @Test
    void failedCheckMapsToCodeAndFieldAndSavesNothing() {
        record Case(Outcome outcome, String code, String field, int status) {}
        var cases =
                List.of(
                        new Case(Outcome.UNAUTHORIZED, "connections.token-rejected", "token", 422),
                        new Case(
                                Outcome.MISSING_SCOPE,
                                "connections.token-missing-scope",
                                "token",
                                422),
                        new Case(
                                Outcome.PROJECT_NOT_FOUND,
                                "connections.project-not-found",
                                "project",
                                422),
                        new Case(Outcome.UNREACHABLE, "connections.unavailable", null, 502));
        for (Case c : cases) {
            provider.outcome.set(c.outcome());
            assertThatThrownBy(() -> manager.create(create()))
                    .isInstanceOfSatisfying(
                            ConnectionException.class,
                            e -> {
                                assertThat(e.getCode()).isEqualTo(c.code());
                                assertThat(e.getField()).isEqualTo(c.field());
                                assertThat(e.getStatus().value()).isEqualTo(c.status());
                            });
        }
        verify(service, never()).create(any());
    }

    @Test
    void unknownProviderIsRejectedOnProviderKind() {
        var request = new ConnectionCreateRequest("nope", "https://x.test/o", "P", "t", null);
        assertThatThrownBy(() -> manager.create(request))
                .isInstanceOfSatisfying(
                        ConnectionException.class,
                        e -> assertThat(e.getField()).isEqualTo("providerKind"));
    }

    @Test
    void updateWithEmptyTokenChecksTheStoredOne() {
        UUID id = UUID.randomUUID();
        when(service.secretOf(id)).thenReturn(Optional.of("stored"));

        manager.update(id, update(""));

        assertThat(provider.lastSecret.get()).isEqualTo("stored");
        verify(service).update(any(), any());
    }

    @Test
    void updateWithNewTokenChecksThatOne() {
        UUID id = UUID.randomUUID();

        manager.update(id, update("fresh"));

        assertThat(provider.lastSecret.get()).isEqualTo("fresh");
    }

    @Test
    void updateWithoutAnyTokenAsksForOne() {
        UUID id = UUID.randomUUID();
        when(service.secretOf(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> manager.update(id, update(null)))
                .isInstanceOfSatisfying(
                        ConnectionException.class,
                        e -> assertThat(e.getCode()).isEqualTo("connections.token-required"));
        assertThat(provider.calls.get()).isZero();
    }

    @Test
    void failedCheckOnUpdateKeepsRow() {
        provider.outcome.set(Outcome.UNAUTHORIZED);
        assertThatThrownBy(() -> manager.update(UUID.randomUUID(), update("x")))
                .isInstanceOf(ConnectionException.class);
        verify(service, never()).update(any(), any());
        assertThat(new ConnectionCheck(Outcome.OK, "").outcome()).isEqualTo(Outcome.OK);
    }
}
