package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

class ReviewServiceTest {

    private static final ConnectionTarget TARGET =
            new ConnectionTarget("https://dev.azure.com/acme", "Web");
    private static final ActiveConnection ACTIVE = new ActiveConnection("fake", TARGET, "pat-123");

    private final PullRequestProvider provider = mock(PullRequestProvider.class);
    private final ConnectionService connections = mock(ConnectionService.class);
    private final ReviewService service = new ReviewService(List.of(provider), connections);

    @Test
    void returnsMappedPullRequestsWithMineFlagIgnoringIdCase() {
        Instant created = Instant.parse("2026-12-10T09:15:30Z");
        when(provider.kind()).thenReturn("fake");
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.currentUserId(TARGET, "pat-123")).thenReturn("User-ABC");
        when(provider.openPullRequests(TARGET, "pat-123"))
                .thenReturn(
                        List.of(
                                new PullRequestSummary(
                                        1L,
                                        "My PR",
                                        false,
                                        "web",
                                        "Me",
                                        "user-abc",
                                        "feat/a",
                                        "main",
                                        created,
                                        "https://dev.azure.com/acme/Web/_git/web/pullrequest/1"),
                                new PullRequestSummary(
                                        2L,
                                        "Other PR",
                                        true,
                                        "api",
                                        "Other",
                                        "user-xyz",
                                        "fix/b",
                                        "main",
                                        created,
                                        "https://dev.azure.com/acme/Web/_git/api/pullrequest/2")));

        List<PullRequestResponse> result = service.openPullRequests();

        assertThat(result)
                .containsExactly(
                        new PullRequestResponse(
                                1L,
                                "My PR",
                                false,
                                "web",
                                "Me",
                                "feat/a",
                                "main",
                                created,
                                true,
                                "https://dev.azure.com/acme/Web/_git/web/pullrequest/1"),
                        new PullRequestResponse(
                                2L,
                                "Other PR",
                                true,
                                "api",
                                "Other",
                                "fix/b",
                                "main",
                                created,
                                false,
                                "https://dev.azure.com/acme/Web/_git/api/pullrequest/2"));
    }

    @Test
    void throws404WhenNoActiveConnection() {
        when(connections.active()).thenReturn(Optional.empty());

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewException.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                            assertThat(e.getCode()).isEqualTo("connections.not-found");
                        });
    }

    @Test
    void mapsProviderFailuresToExpectedCodes() {
        record Case(Outcome outcome, HttpStatus status, String code) {}
        var cases =
                List.of(
                        new Case(
                                Outcome.UNAUTHORIZED,
                                HttpStatus.BAD_GATEWAY,
                                "connections.token-rejected"),
                        new Case(
                                Outcome.MISSING_SCOPE,
                                HttpStatus.BAD_GATEWAY,
                                "connections.token-rejected"),
                        new Case(
                                Outcome.UNREACHABLE,
                                HttpStatus.BAD_GATEWAY,
                                "connections.unavailable"),
                        new Case(
                                Outcome.PROJECT_NOT_FOUND,
                                HttpStatus.BAD_GATEWAY,
                                "connections.unavailable"));
        when(provider.kind()).thenReturn("fake");
        when(connections.active()).thenReturn(Optional.of(ACTIVE));

        for (Case c : cases) {
            doThrow(new ProviderFailure(c.outcome(), "boom"))
                    .when(provider)
                    .currentUserId(TARGET, "pat-123");
            assertThatThrownBy(service::openPullRequests)
                    .isInstanceOfSatisfying(
                            ReviewException.class,
                            e -> {
                                assertThat(e.getStatus()).isEqualTo(c.status());
                                assertThat(e.getCode()).isEqualTo(c.code());
                            });
        }
    }

    @Test
    void throws502WhenProviderIsUnknown() {
        when(provider.kind()).thenReturn("other");
        when(connections.active()).thenReturn(Optional.of(ACTIVE));

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewException.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                            assertThat(e.getCode()).isEqualTo("connections.unavailable");
                        });
    }
}
